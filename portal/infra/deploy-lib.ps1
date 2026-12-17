# Deploy helpers: a guarded deploy through change sets. Windows PowerShell 5.1.
# Needs common.ps1 (Invoke-Aws, Fail, Say). Dot-source it after common.ps1.

# Resource types that must never be removed or replaced by a deploy.
$ProtectedTypes = @('AWS::S3::Bucket', 'AWS::Cognito::UserPool', 'AWS::Cognito::UserPoolClient', 'AWS::CloudFront::Distribution')

# Takes the ResourceChange objects of a change set. Returns one plain sentence per problem.
# $isNewStack is true for a CREATE change set (nothing exists yet, so nothing can be removed).
function Get-GuardProblems($changes, [bool]$isNewStack) {
    $problems = @()
    if ($isNewStack) { return $problems }
    foreach ($c in @($changes)) {
        $rc = $c.ResourceChange
        if (-not $rc) { continue }
        $name = "$($rc.LogicalResourceId) ($($rc.ResourceType))"
        if ($rc.Action -eq 'Remove') {
            $problems += "$name would be REMOVED from the stack."
        }
        elseif ($rc.Action -eq 'Modify' -and ($rc.Replacement -eq 'True' -or $rc.Replacement -eq 'Conditional') -and ($ProtectedTypes -contains $rc.ResourceType)) {
            $problems += "$name would be REPLACED (Replacement = $($rc.Replacement))."
        }
    }
    return $problems
}

function Show-StackFailures([string]$name) {
    $ev = Invoke-Aws cloudformation describe-stack-events --stack-name $name --max-items 60 --query 'StackEvents[?contains(ResourceStatus,`FAILED`)].[LogicalResourceId,ResourceStatusReason]' --output text
    Write-Host 'What failed:' -ForegroundColor Yellow
    Write-Host $ev
}

# Returns the stack status, or $null when the stack does not exist. Stops on any other error.
function Get-StackStatus([string]$name) {
    $out = (Invoke-Aws cloudformation describe-stacks --stack-name $name --query 'Stacks[0].StackStatus' --output text).Trim()
    if ($script:AwsExit -eq 0) { return $out }
    if ($out -match 'does not exist') { return $null }
    Fail "Could not read stack $name`: $out"
}

# A stack whose first create failed (ROLLBACK_COMPLETE), or that was only ever prepared and never created
# (REVIEW_IN_PROGRESS), is empty and blocks the next deploy. Remove it.
function Clear-FailedStack([string]$name) {
    $status = Get-StackStatus $name
    if ($status -eq 'ROLLBACK_COMPLETE' -or $status -eq 'REVIEW_IN_PROGRESS') {
        Write-Host "Removing the empty stack left by an earlier try ($name, $status)."
        $null = Invoke-Aws cloudformation delete-stack --stack-name $name
        if ($script:AwsExit -ne 0) { Fail "Could not remove the empty stack $name." }
        $null = Invoke-Aws cloudformation wait stack-delete-complete --stack-name $name
        if ($script:AwsExit -ne 0) { Fail "The empty stack $name did not finish deleting." }
    }
}

# Deploys one stack through a change set. Nothing is changed until the guard has read the change set.
#   -Overrides: hashtable of parameter values. Other parameters keep the value already on the stack.
# Returns $true when something was executed, $false when there was nothing to change.
function Deploy-Stack([string]$Name, [string]$TemplateFile, [hashtable]$Overrides, [string]$ProjectTag) {
    $templatePath = (Resolve-Path -LiteralPath $TemplateFile).Path
    if ((Get-Item -LiteralPath $templatePath).Length -gt 51200) { Fail "$TemplateFile is larger than 51,200 bytes and cannot be passed inline." }
    $uri = 'file://' + ($templatePath -replace '\\', '/')

    Clear-FailedStack $Name
    $status = Get-StackStatus $Name
    $isNew = ($null -eq $status)
    if (-not $isNew -and $status -notmatch '^(CREATE_COMPLETE|UPDATE_COMPLETE|UPDATE_ROLLBACK_COMPLETE|IMPORT_COMPLETE|IMPORT_ROLLBACK_COMPLETE)$') {
        Fail "Stack $Name is in state $status. Wait for it, or fix it in the CloudFormation console, then run again."
    }

    # Parameters: the ones given, plus the old value of every other parameter that is in both the stack and the template.
    $inTemplate = (Invoke-Aws cloudformation validate-template --template-body $uri --query 'Parameters[].ParameterKey' --output json)
    if ($script:AwsExit -ne 0) { Fail "The template $TemplateFile is not valid: $inTemplate" }
    $templateKeys = @($inTemplate | ConvertFrom-Json)
    $params = @()
    foreach ($k in $Overrides.Keys) { $params += @{ ParameterKey = $k; ParameterValue = [string]$Overrides[$k] } }
    if (-not $isNew) {
        $have = Invoke-Aws cloudformation describe-stacks --stack-name $Name --query 'Stacks[0].Parameters[].ParameterKey' --output json
        if ($script:AwsExit -ne 0) { Fail "Could not read the parameters of $Name`: $have" }
        foreach ($k in @($have | ConvertFrom-Json)) {
            if (($templateKeys -contains $k) -and -not $Overrides.ContainsKey($k)) { $params += @{ ParameterKey = $k; UsePreviousValue = $true } }
        }
    }
    $buildDir = Join-Path $InfraDir '.build'
    $paramFile = Join-Path $buildDir "params-$Name.json"
    # ConvertTo-Json turns a one-item array into a bare object, so the brackets are added by hand.
    $json = '[' + ((@($params) | ForEach-Object { $_ | ConvertTo-Json -Compress }) -join ',') + ']'
    [System.IO.File]::WriteAllText($paramFile, $json, (New-Object System.Text.UTF8Encoding($false)))

    $csName = 'deploy-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    $csType = if ($isNew) { 'CREATE' } else { 'UPDATE' }
    Write-Host "Preparing a change set ($csType) for $Name. Nothing is changed yet."
    $out = Invoke-Aws cloudformation create-change-set --stack-name $Name --change-set-name $csName --change-set-type $csType --template-body $uri --parameters "file://$($paramFile -replace '\\', '/')" --capabilities CAPABILITY_NAMED_IAM --tags "Key=Project,Value=$ProjectTag"
    if ($script:AwsExit -ne 0) { Fail "Could not prepare the change set for $Name`: $out" }

    $cs = $null
    for ($i = 0; $i -lt 200; $i++) {
        $j = Invoke-Aws cloudformation describe-change-set --stack-name $Name --change-set-name $csName --output json
        if ($script:AwsExit -ne 0) { Fail "Could not read the change set of $Name`: $j" }
        $cs = $j | ConvertFrom-Json
        if ($cs.Status -eq 'CREATE_COMPLETE' -or $cs.Status -eq 'FAILED') { break }
        Start-Sleep -Seconds 3
    }
    if ($cs.Status -eq 'FAILED') {
        $reason = "$($cs.StatusReason)"
        $null = Invoke-Aws cloudformation delete-change-set --stack-name $Name --change-set-name $csName
        if ($reason -match "didn't contain changes|No updates are to be performed") {
            Write-Host "No changes for $Name."
            return $false
        }
        Fail "The change set for $Name failed: $reason"
    }
    if ($cs.Status -ne 'CREATE_COMPLETE') { Fail "The change set for $Name did not finish (status $($cs.Status))." }

    Write-Host "Changes for $Name`:"
    foreach ($c in @($cs.Changes)) {
        $rc = $c.ResourceChange
        $rep = if ($rc.Replacement) { " replacement=$($rc.Replacement)" } else { '' }
        Write-Host "  $($rc.Action) $($rc.LogicalResourceId) ($($rc.ResourceType))$rep"
    }
    $problems = Get-GuardProblems $cs.Changes $isNew
    if ($problems.Count -gt 0) {
        $null = Invoke-Aws cloudformation delete-change-set --stack-name $Name --change-set-name $csName
        Write-Host ''
        foreach ($p in $problems) { Write-Host "  $p" -ForegroundColor Red }
        $script:SoftFail = $false   # a stop from the guard always ends the run
        Fail "Deploy stopped for stack $Name. The change above could destroy data or the portal address. Nothing was changed."
    }

    $out = Invoke-Aws cloudformation execute-change-set --stack-name $Name --change-set-name $csName
    if ($script:AwsExit -ne 0) { Fail "Could not start the change set of $Name`: $out" }
    $waitCmd = if ($isNew) { 'stack-create-complete' } else { 'stack-update-complete' }
    $null = Invoke-Aws cloudformation wait $waitCmd --stack-name $Name
    if ($script:AwsExit -ne 0) { Show-StackFailures $Name; Fail "The deploy of $Name failed. Read the message above." }
    Write-Host "Stack $Name is up to date."
    return $true
}
