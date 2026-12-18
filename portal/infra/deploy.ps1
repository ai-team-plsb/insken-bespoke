# Deploys the SEMy Portal POC. Safe to run again and again.
#   deploy.ps1            deploys poc (the live one)
#   deploy.ps1 -Env test  deploys test
param([ValidateSet('poc', 'test')][string]$Env = 'poc')

. "$PSScriptRoot\common.ps1"
. "$PSScriptRoot\deploy-lib.ps1"
. "$PSScriptRoot\test-logins.ps1"
Set-Env $Env

# Content-Security-Policy per environment (template parameter Csp). poc follows after it is proven on test.
$CspByEnv = @{ poc = 'off'; test = 'on' }
$Csp = $CspByEnv[$Env]
$ProjectTag = "semy-portal-$Env"

$Artifacts = "semy-portal-poc-artifacts-$Account-$Region"
$BuildDir  = Join-Path $InfraDir '.build'
$StageDir  = Join-Path $BuildDir 'api'
$chatFile = Join-Path $BuildDir 'quick-chat-test.txt'
$chatParams = @{}
if ($Env -eq 'test') { $chatParams['TestChatAgentId'] = '' }
if ($Env -eq 'test' -and (Test-Path -LiteralPath $chatFile)) {
    $agent = ([string](Get-Content -Raw -LiteralPath $chatFile)).Trim()
    if ($agent -notmatch '^[a-zA-Z0-9_-]{0,128}$') { Fail 'Invalid Quick chat agent ID.' }
    $chatParams['TestChatAgentId'] = $agent
}

if (-not (Test-Path -LiteralPath $BuildDir)) { New-Item -ItemType Directory -Path $BuildDir | Out-Null }
# Everything shown here is also saved, so a failed run can be read afterwards. Passwords are never printed.
try { Start-Transcript -Path (Join-Path $BuildDir "deploy-log-$Env.txt") -Force | Out-Null } catch { }

Say "Deploying environment: $Env (stack $Stack, Csp $Csp)"

Say 'Step 1 of 9: checking your AWS sign-in...'
Test-Login
Write-Host "Signed in to account $Account."
if ($chatParams['TestChatAgentId']) {
    $raw = Invoke-Aws quicksight describe-agent --aws-account-id $Account --agent-id $agent --output json
    if ($script:AwsExit -ne 0) { Fail 'Cannot verify the SEMy test agent.' }
    $details = ($raw | ConvertFrom-Json -ErrorAction Stop).Agent
    if ($details.AgentStatus -ne 'ACTIVE' -or $details.AgentLifecycle -ne 'PUBLISHED' -or
        $details.ActionConnectors -or $details.Spaces.Count -ne 1) {
        Fail 'Chat needs one published, active agent with one space and no actions.'
    }
    $spaceArn = $details.Spaces[0]
    $prefix = "arn:aws:quicksight:${Region}:${Account}:"
    if ($spaceArn -cnotmatch "^$($prefix)space/([a-zA-Z0-9_-]+)$") { Fail 'Unexpected Quick space ARN.' }
    $spaceId = $spaceArn.Split('/')[-1]
    $raw = Invoke-Aws quicksight list-space-resources --aws-account-id $Account --space-id $spaceId --output json
    if ($script:AwsExit -ne 0) { Fail 'Cannot verify the test dashboard space.' }
    $resources = ($raw | ConvertFrom-Json -ErrorAction Stop).SpaceResources
    if ($resources.Count -ne 1 -or $resources[0].ResourceType -ne 'DASHBOARD' -or
        $resources[0].ResourceDetails.resourceArn -cne "${prefix}dashboard/semy-portal-test-dashboard") {
        Fail 'The Quick space must contain only the SEMy test dashboard.'
    }
}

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
    $packaged = ".build/packaged-$Env.yaml"
    $out = Invoke-Aws cloudformation package --template-file template.yaml --s3-bucket $Artifacts --output-template-file $packaged
    if ($script:AwsExit -ne 0) { Fail "Packaging failed: $out" }

    Clear-FailedStack $Stack

    # Keep the address that is already set, so a re-run does not reset it.
    $origin = Invoke-Aws cloudformation describe-stacks --stack-name $Stack --query 'Stacks[0].Parameters[?ParameterKey==`PortalOrigin`].ParameterValue' --output text
    if ($script:AwsExit -ne 0) { $origin = '' }
    $origin = $origin.Trim()
    if ($origin -eq 'None') { $origin = '' }

    # The guard reads the change set first and stops before anything is removed or replaced.
    $null = Deploy-Stack -Name $Stack -TemplateFile $packaged -Overrides (@{ PortalOrigin = $origin; EnvName = $Env; Csp = $Csp } + $chatParams) -ProjectTag $ProjectTag

    Say 'Step 5 of 9: checking the portal address...'
    $o = Get-StackOutputs
    $url = $o['PortalUrl']
    if ($origin -ne $url) {
        Write-Host 'Setting the portal address inside the stack (second deploy).'
        $null = Deploy-Stack -Name $Stack -TemplateFile $packaged -Overrides (@{ PortalOrigin = $url; EnvName = $Env; Csp = $Csp } + $chatParams) -ProjectTag $ProjectTag
        $o = Get-StackOutputs
    } else {
        Write-Host 'Already set.'
    }

    Say 'Step 6 of 9: uploading the web pages...'
    # CloudFront caching is disabled, but browsers can reuse old files. Revalidate
    # every page and version its CSS/JS links to bypass earlier cached assets.
    # Copy first so unchanged files also receive the header (sync skips them).
    $web = Join-Path $PortalDir 'web'
    $bucket = "s3://$($o['SiteBucketName'])/"
    $cache = 'no-cache, max-age=0, must-revalidate'
    $pages = Get-ChildItem -LiteralPath $web -Filter '*.html' -File
    if (!$pages) { Fail 'No portal pages found.' }
    $stage = Join-Path $BuildDir "pages-$Env"
    New-Item -ItemType Directory -Path $stage -Force -ErrorAction Stop | Out-Null
    foreach ($page in $pages) {
        $html = [IO.File]::ReadAllText($page.FullName)
        $html = [regex]::Replace($html, '(?:src|href)="(/assets/[\w./-]+\.(?:css|js))"', {
            param($asset)
            $file = Join-Path $web $asset.Groups[1].Value.TrimStart('/')
            $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash.Substring(0, 16)
            return $asset.Value.TrimEnd('"') + '?v=' + $hash + '"'
        })
        [IO.File]::WriteAllText((Join-Path $stage $page.Name), $html, [Text.UTF8Encoding]::new($false))
    }
    # Publish assets before pages. Never include web/test or touch samples here.
    # Retired objects are removed after the upload (below).
    $out = Invoke-Aws s3 cp $web $bucket --recursive --exclude 'test/*' --exclude 'samples/*' --exclude '*.html' --cache-control $cache
    Write-Host $out
    if ($script:AwsExit -ne 0) { Fail 'Uploading portal assets failed.' }
    # The AWS CLI may not know these two types; set them explicitly.
    foreach ($t in @(@('*.woff2', 'font/woff2'), @('*.webp', 'image/webp'))) {
        $out = Invoke-Aws s3 cp $web $bucket --recursive --exclude '*' --include $t[0] --exclude 'test/*' --exclude 'samples/*' --cache-control $cache --content-type $t[1]
        Write-Host $out
        if ($script:AwsExit -ne 0) { Fail "Uploading $($t[0]) files failed." }
    }
    foreach ($page in $pages) {
        $out = Invoke-Aws s3 cp (Join-Path $stage $page.Name) "$bucket$($page.Name)" --cache-control $cache --content-type 'text/html; charset=utf-8'
        Write-Host $out
        if ($script:AwsExit -ne 0) { Fail "Uploading $($page.Name) failed." }
    }

    # Remove site objects that no longer exist in web/, including any web/test/* uploaded by older deploys.
    # samples/* is managed by step 6b and is never touched here.
    $keep = @{}
    Get-ChildItem -LiteralPath $web -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($web.Length + 1).Replace('\', '/')
        if ($rel -notlike 'test/*') { $keep[$rel] = $true }
    }
    $out = Invoke-Aws s3api list-objects-v2 --bucket $o['SiteBucketName'] --query 'Contents[].Key' --output json
    if ($script:AwsExit -ne 0) { Fail 'Listing the site bucket failed.' }
    $old = @(($out | ConvertFrom-Json) | Where-Object { $_ -and $_ -notlike 'samples/*' -and !$keep.ContainsKey($_) })
    foreach ($key in $old) {
        Write-Host "Removing retired file: $key"
        $null = Invoke-Aws s3 rm "$bucket$key"
        if ($script:AwsExit -ne 0) { Fail "Removing $key failed." }
    }

    if ($Env -eq 'test') {
        Say 'Step 6b of 9 (test only): sample documents...'
        $samples = Join-Path $PortalDir 'samples'
        if (Test-Path -LiteralPath $samples) {
            $out = Invoke-Aws s3 sync $samples "s3://$($o['SiteBucketName'])/samples/"
            Write-Host $out
            if ($script:AwsExit -ne 0) { Fail 'Copying the sample documents failed.' }
        } else {
            Write-Host 'Note: the folder portal\samples does not exist yet. The sample documents are skipped.'
        }

        Say 'Step 6c of 9 (test only): shared test logins...'
        Initialize-TestLogins $o['UserPoolId'] $url

        Say 'Step 6d of 9 (test only): seeding the test data...'
        $answer = Invoke-PortalLambda $o['ApiFunctionName'] '{"action":"seed-test"}'
        Write-Host ('Answer: ' + $answer)
    }

    Say 'Step 7 of 9: preparing the data tables for Quick...'
    $answer = Invoke-PortalLambda $o['ApiFunctionName'] '{"action":"rebuild-quick"}'
    Write-Host ('Answer: ' + $answer)

    Say 'Step 8 of 9: Quick dashboard...'
    $quickFile = Join-Path $InfraDir 'quick.yaml'
    if (Test-Path -LiteralPath $quickFile) {
        $out = Invoke-Aws quicksight create-group --aws-account-id $Account --namespace default --group-name $StafName
        if ($script:AwsExit -ne 0) {
            if ($out -match 'ResourceExistsException|already exists') { Write-Host 'Quick group already exists.' }
            else { $quickFailed = $true; Write-Host "Could not create the Quick group: $out" -ForegroundColor Yellow }
        } else { Write-Host 'Quick group created.' }
        # A failure here must not hide that the portal itself is live, so it is caught. A guard stop is not.
        $script:SoftFail = $true
        try {
            $null = Deploy-Stack -Name "$Stack-quick" -TemplateFile 'quick.yaml' -Overrides @{ DataBucketName = $o['DataBucketName']; EnvName = $Env } -ProjectTag $ProjectTag
        } catch {
            $quickFailed = $true
            Write-Host "The dashboard step failed. The portal itself is live. The reason is saved in infra\.build\deploy-log-$Env.txt." -ForegroundColor Yellow
        } finally {
            $script:SoftFail = $false
        }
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
if ($Env -eq 'test') { Write-Host "Test logins: $(Join-Path $BuildDir 'test-logins.txt')" -ForegroundColor Green }
if ($quickFailed) { Write-Host 'Dashboard: NOT ready (see the yellow message above).' -ForegroundColor Yellow }
try { Stop-Transcript | Out-Null } catch { }
