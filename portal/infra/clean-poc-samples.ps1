# Removes the two sample applications made during testing from the LIVE poc data bucket,
# including every old version, then rebuilds the Quick tables.
# The ids are fixed on purpose. This script accepts no input and cannot target anything else.
. "$PSScriptRoot\common.ps1"
Set-Env 'poc'

$Prefixes = @(
    'applications/A-20261217-M0UXOD/',
    'applications/A-20261217-UKCTPS/',
    'reports/A-20261217-M0UXOD/',
    'reports/A-20261217-UKCTPS/'
)
$ExpectedBucket = "semy-portal-poc-data-$Account-$Region"

Say 'Checking your AWS sign-in...'
Test-Login
$o = Get-StackOutputs
$bucket = $o['DataBucketName']
if ($bucket -cne $ExpectedBucket) { Fail "The data bucket is '$bucket', not '$ExpectedBucket'. Nothing was changed." }

Write-Host ''
Write-Host "This will PERMANENTLY delete, with all old versions, everything under these folders in $bucket :" -ForegroundColor Yellow
foreach ($p in $Prefixes) { Write-Host "  $p" }
Write-Host 'Nothing else is touched. It cannot be undone.'
$answer = Read-Host 'Type YES to continue'
if ($answer -cne 'YES') { Fail 'Nothing was changed.' }

$build = Join-Path $InfraDir '.build'
if (-not (Test-Path -LiteralPath $build)) { New-Item -ItemType Directory -Path $build | Out-Null }
$batchFile = Join-Path $build 'delete-batch.json'
$total = 0

foreach ($prefix in $Prefixes) {
    Say "Deleting $prefix ..."
    $json = Invoke-Aws s3api list-object-versions --bucket $bucket --prefix $prefix --output json
    if ($script:AwsExit -ne 0) { Fail "Could not list $prefix : $json" }
    $list = $json | ConvertFrom-Json
    $items = @()
    foreach ($v in @($list.Versions) + @($list.DeleteMarkers)) {
        if ($null -eq $v) { continue }
        # Second guard: only keys that start with this exact prefix are ever deleted.
        if (-not ([string]$v.Key).StartsWith($prefix)) { Fail "Unexpected key $($v.Key). Nothing more was deleted." }
        $items += @{ Key = $v.Key; VersionId = $v.VersionId }
    }
    if ($items.Count -eq 0) { Write-Host '  nothing found.'; continue }
    for ($i = 0; $i -lt $items.Count; $i += 500) {
        $last = [Math]::Min($i + 499, $items.Count - 1)
        $batch = @{ Objects = @($items[$i..$last]); Quiet = $true } | ConvertTo-Json -Depth 4 -Compress
        [System.IO.File]::WriteAllText($batchFile, $batch, (New-Object System.Text.UTF8Encoding($false)))
        $out = Invoke-Aws s3api delete-objects --bucket $bucket --delete ('file://' + ($batchFile -replace '\\', '/')) --output json
        if ($script:AwsExit -ne 0) { Fail "Delete failed: $out" }
        if ($out -match '"Errors"') { Fail "Some objects could not be deleted: $out" }
    }
    $total += $items.Count
    Write-Host "  deleted $($items.Count) versions."
}
Write-Host ''
Write-Host "Deleted $total object versions in total." -ForegroundColor Green

Say 'Rebuilding the Quick tables...'
$answer = Invoke-PortalLambda $o['ApiFunctionName'] '{"action":"rebuild-quick"}'
Write-Host ('Answer: ' + $answer)
