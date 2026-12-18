# Shared helpers for the portal scripts. Windows PowerShell 5.1.
$ErrorActionPreference = 'Continue'

$AwsProfile = 'kuskop'
$Region   = 'ap-southeast-2'
$Account  = '141287515082'
$Stack    = 'semy-portal-poc'
$EnvName  = 'poc'
$DeployCmd = 'DEPLOY.cmd'
# Names that do not follow the plain semy-portal-<env> prefix (same as the Mappings in the templates).
$StafNames = @{ poc = 'semy-portal-staf'; test = 'semy-portal-test-staf' }
$StafName = $StafNames['poc']
$InfraDir = $PSScriptRoot
$PortalDir = Split-Path -Parent $PSScriptRoot

# Points every name at one environment: poc (live) or test.
function Set-Env([string]$name) {
    if ($name -cne 'poc' -and $name -cne 'test') { Fail "Unknown environment '$name'. Use poc or test." }
    $script:EnvName   = $name
    $script:Stack     = "semy-portal-$name"
    $script:StafName  = $StafNames[$name]
    $script:DeployCmd = if ($name -eq 'test') { 'DEPLOY TEST.cmd' } else { 'DEPLOY.cmd' }
}

# Asks which environment to work on. Only the two exact answers are accepted.
function Read-EnvChoice {
    $answer = (Read-Host 'Which environment? Type poc or test').Trim().ToLower()
    if ($answer -ne 'poc' -and $answer -ne 'test') { Fail 'Type poc or test.' }
    Set-Env $answer
}

function Say([string]$msg) { Write-Host ''; Write-Host $msg -ForegroundColor Cyan }
function Fail([string]$msg) {
    Write-Host ''
    Write-Host "STOP: $msg" -ForegroundColor Red
    # A step that may fail without ending the run (the dashboard step) sets $script:SoftFail and catches this.
    if ($script:SoftFail) { throw $msg }
    exit 1
}

# Runs `aws <args> --profile --region`, returns all output as one string, sets $script:AwsExit.
function Invoke-Aws {
    $out = & aws @args --profile $AwsProfile --region $Region 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { "$_" } } | Where-Object { $_ -ne 'System.Management.Automation.RemoteException' }
    $script:AwsExit = $LASTEXITCODE
    return ($out -join "`n")
}

function Test-Login {
    $out = Invoke-Aws sts get-caller-identity --output json
    if ($script:AwsExit -ne 0) { Fail 'Cannot reach AWS. Double-click LOGIN.cmd first.' }
    $id = $out | ConvertFrom-Json
    if ($id.Account -ne $Account) { Fail "Wrong AWS account ($($id.Account)). This portal must use account $Account." }
}

# Returns the stack outputs as a hashtable. Stops when the stack does not exist.
function Get-StackOutputs {
    $out = Invoke-Aws cloudformation describe-stacks --stack-name $Stack --query 'Stacks[0].Outputs' --output json
    if ($script:AwsExit -ne 0) { Fail "Stack $Stack not found. Run $DeployCmd first." }
    $map = @{}
    foreach ($o in ($out | ConvertFrom-Json)) { $map[$o.OutputKey] = $o.OutputValue }
    return $map
}

function Read-Email {
    $email = (Read-Host 'Email address').Trim().ToLower()
    if ($email -notmatch '^[^\s@/\\]+@[^\s@/\\]+\.[^\s@/\\]+$') { Fail 'That does not look like an email address.' }
    return $email
}

# Runs the portal Lambda with a JSON payload (read-write: only call it for an action you mean to run).
# Returns the answer text. Stops on an error. Needs the .build folder.
function Invoke-PortalLambda([string]$functionName, [string]$payloadJson) {
    $build = Join-Path $InfraDir '.build'
    if (-not (Test-Path -LiteralPath $build)) { New-Item -ItemType Directory -Path $build | Out-Null }
    $payloadFile = Join-Path $build 'payload.json'
    $answerFile = Join-Path $build 'invoke.json'
    [System.IO.File]::WriteAllText($payloadFile, $payloadJson, (New-Object System.Text.UTF8Encoding($false)))
    $out = Invoke-Aws lambda invoke --function-name $functionName --cli-read-timeout 200 --payload ('fileb://' + ($payloadFile -replace '\\', '/')) ($answerFile -replace '\\', '/')
    if ($script:AwsExit -ne 0) { Fail "Could not run the function: $out" }
    if ($out -match 'FunctionError') { Write-Host $out -ForegroundColor Yellow }
    return (Get-Content -LiteralPath $answerFile -Raw)
}
