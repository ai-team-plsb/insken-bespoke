. "$PSScriptRoot\common.ps1"

Read-EnvChoice

Say "Checking your AWS sign-in ($EnvName)..."
Test-Login
$pool = (Get-StackOutputs)['UserPoolId']

$email = Read-Email

Say 'Looking for the user...'
$null = Invoke-Aws cognito-idp admin-get-user --user-pool-id $pool --username $email
if ($script:AwsExit -ne 0) { Fail 'User not found. Ask them to register on the portal first.' }

Say 'Adding the user to the staff group...'
$out = Invoke-Aws cognito-idp admin-add-user-to-group --user-pool-id $pool --username $email --group-name staf
if ($script:AwsExit -ne 0) { Fail "Could not add the user: $out" }

Write-Host ''
Write-Host "$email is now staff. They must sign out and sign in again." -ForegroundColor Green
