# Shared helpers for the portal scripts. Windows PowerShell 5.1.
$ErrorActionPreference = 'Continue'

$AwsProfile = 'kuskop'
$Region   = 'ap-southeast-2'
$Account  = '141287515082'
$Stack    = 'semy-portal-poc'
$InfraDir = $PSScriptRoot
$PortalDir = Split-Path -Parent $PSScriptRoot

function Say([string]$msg) { Write-Host ''; Write-Host $msg -ForegroundColor Cyan }
function Fail([string]$msg) {
    Write-Host ''
    Write-Host "STOP: $msg" -ForegroundColor Red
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
    if ($script:AwsExit -ne 0) { Fail "Stack $Stack not found. Run DEPLOY.cmd first." }
    $map = @{}
    foreach ($o in ($out | ConvertFrom-Json)) { $map[$o.OutputKey] = $o.OutputValue }
    return $map
}

function Read-Email {
    $email = (Read-Host 'Email address').Trim().ToLower()
    if ($email -notmatch '^[^\s@/\\]+@[^\s@/\\]+\.[^\s@/\\]+$') { Fail 'That does not look like an email address.' }
    return $email
}
