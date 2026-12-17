# Deploys the SEMy Portal POC. Safe to run again and again.
. "$PSScriptRoot\common.ps1"

$Artifacts = "semy-portal-poc-artifacts-$Account-$Region"
$BuildDir  = Join-Path $InfraDir '.build'
$StageDir  = Join-Path $BuildDir 'api'

if (-not (Test-Path -LiteralPath $BuildDir)) { New-Item -ItemType Directory -Path $BuildDir | Out-Null }
# Everything shown here is also saved, so a failed run can be read afterwards.
try { Start-Transcript -Path (Join-Path $BuildDir 'deploy-log.txt') -Force | Out-Null } catch { }

function Show-StackFailures([string]$name) {
    $ev = Invoke-Aws cloudformation describe-stack-events --stack-name $name --max-items 60 --query 'StackEvents[?contains(ResourceStatus,`FAILED`)].[LogicalResourceId,ResourceStatusReason]' --output text
    Write-Host 'What failed:' -ForegroundColor Yellow
    Write-Host $ev
}

# A stack whose first create failed is left empty in ROLLBACK_COMPLETE and blocks the next deploy. Remove it.
function Clear-FailedStack([string]$name) {
    $status = (Invoke-Aws cloudformation describe-stacks --stack-name $name --query 'Stacks[0].StackStatus' --output text).Trim()
    if ($script:AwsExit -eq 0 -and $status -eq 'ROLLBACK_COMPLETE') {
        Write-Host "Removing the empty stack left by an earlier failed try ($name)."
        $null = Invoke-Aws cloudformation delete-stack --stack-name $name
        $null = Invoke-Aws cloudformation wait stack-delete-complete --stack-name $name
    }
}

Say 'Step 1 of 9: checking your AWS sign-in...'
Test-Login
Write-Host "Signed in to account $Account."

Say 'Step 2 of 9: preparing the API code and its packages (npm ci)...'
# A clean copy goes to infra\.build\api, so tests and local data never reach AWS.
$null = robocopy (Join-Path $PortalDir 'api') $StageDir /MIR /XD node_modules test .local-data /XF local.mjs README.md /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { Fail 'Could not copy the API code.' }
Push-Location $StageDir
cmd /c npm ci --omit=dev --no-audit --no-fund
$npmExit = $LASTEXITCODE
Pop-Location
if ($npmExit -ne 0) { Fail 'npm ci failed. Check that Node.js is installed and portal\api\package-lock.json exists.' }

Say "Step 3 of 9: checking the upload bucket $Artifacts..."
$null = Invoke-Aws s3api head-bucket --bucket $Artifacts
if ($script:AwsExit -ne 0) {
    Write-Host 'Creating it.'
    $out = Invoke-Aws s3api create-bucket --bucket $Artifacts --create-bucket-configuration "LocationConstraint=$Region"
    if ($script:AwsExit -ne 0) { Fail "Could not create the bucket: $out" }
}
$out = Invoke-Aws s3api put-public-access-block --bucket $Artifacts --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'
if ($script:AwsExit -ne 0) { Fail "Could not lock the bucket: $out" }

Say 'Step 4 of 9: building and deploying the portal (the first time takes about 10 minutes)...'
Push-Location $InfraDir
try {
    $out = Invoke-Aws cloudformation package --template-file template.yaml --s3-bucket $Artifacts --output-template-file .build/packaged.yaml
    if ($script:AwsExit -ne 0) { Fail "Packaging failed: $out" }

    Clear-FailedStack $Stack

    # Keep the address that is already set, so a re-run does not reset it.
    $origin = Invoke-Aws cloudformation describe-stacks --stack-name $Stack --query 'Stacks[0].Parameters[?ParameterKey==`PortalOrigin`].ParameterValue' --output text
    if ($script:AwsExit -ne 0) { $origin = '' }
    $origin = $origin.Trim()
    if ($origin -eq 'None') { $origin = '' }

    $out = Invoke-Aws cloudformation deploy --template-file .build/packaged.yaml --stack-name $Stack --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset --parameter-overrides "PortalOrigin=$origin" --tags Project=semy-portal-poc
    Write-Host $out
    if ($script:AwsExit -ne 0) { Show-StackFailures $Stack; Fail 'The deploy failed. Read the message above.' }

    Say 'Step 5 of 9: checking the portal address...'
    $o = Get-StackOutputs
    $url = $o['PortalUrl']
    if ($origin -ne $url) {
        Write-Host 'Setting the portal address inside the stack (second deploy).'
        $out = Invoke-Aws cloudformation deploy --template-file .build/packaged.yaml --stack-name $Stack --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset --parameter-overrides "PortalOrigin=$url" --tags Project=semy-portal-poc
        Write-Host $out
        if ($script:AwsExit -ne 0) { Show-StackFailures $Stack; Fail 'The second deploy failed. Read the message above.' }
        $o = Get-StackOutputs
    } else {
        Write-Host 'Already set.'
    }

    Say 'Step 6 of 9: uploading the web pages...'
    $out = Invoke-Aws s3 sync (Join-Path $PortalDir 'web') "s3://$($o['SiteBucketName'])" --delete
    Write-Host $out
    if ($script:AwsExit -ne 0) { Fail 'Uploading the web pages failed.' }

    Say 'Step 7 of 9: preparing the data tables for Quick...'
    [System.IO.File]::WriteAllText((Join-Path $BuildDir 'payload.json'), '{"action":"rebuild-quick"}', (New-Object System.Text.UTF8Encoding($false)))
    $out = Invoke-Aws lambda invoke --function-name $o['ApiFunctionName'] --cli-read-timeout 200 --payload fileb://.build/payload.json .build/invoke.json
    if ($script:AwsExit -ne 0) { Fail "Could not run the function: $out" }
    Write-Host $out
    Write-Host ('Answer: ' + (Get-Content -LiteralPath (Join-Path $BuildDir 'invoke.json') -Raw))

    Say 'Step 8 of 9: Quick dashboard...'
    $quickFile = Join-Path $InfraDir 'quick.yaml'
    if (Test-Path -LiteralPath $quickFile) {
        $out = Invoke-Aws quicksight create-group --aws-account-id $Account --namespace default --group-name semy-portal-staf
        if ($script:AwsExit -ne 0) {
            if ($out -match 'ResourceExistsException|already exists') { Write-Host 'Quick group already exists.' }
            else { $quickFailed = $true; Write-Host "Could not create the Quick group: $out" -ForegroundColor Yellow }
        } else { Write-Host 'Quick group created.' }
        Clear-FailedStack "$Stack-quick"
        $out = Invoke-Aws cloudformation deploy --template-file quick.yaml --stack-name "$Stack-quick" --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset --parameter-overrides "DataBucketName=$($o['DataBucketName'])" StaffGroupName=semy-portal-staf --tags Project=semy-portal-poc
        Write-Host $out
        if ($script:AwsExit -ne 0) { Show-StackFailures "$Stack-quick"; $quickFailed = $true; Write-Host 'The dashboard step failed. The portal itself is live. The reason is saved in infra\.build\deploy-log.txt.' -ForegroundColor Yellow }
    } else {
        Write-Host 'No quick.yaml yet. The dashboard step is skipped.'
    }
}
finally {
    Pop-Location
}

Say 'Step 9 of 9: done.'
Write-Host ''
Write-Host "Portal address: $url" -ForegroundColor Green
if ($quickFailed) { Write-Host 'Dashboard: NOT ready (see the yellow message above).' -ForegroundColor Yellow }
try { Stop-Transcript | Out-Null } catch { }
