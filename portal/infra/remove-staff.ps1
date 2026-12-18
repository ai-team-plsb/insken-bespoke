. "$PSScriptRoot\common.ps1"

Read-EnvChoice
# Quick users made by this environment start with the name of its anchor role, e.g. semy-portal-staf/ (poc) or semy-portal-test-staf/ (test).
$QuickPrefix = $StafName + '/'

Say "Checking your AWS sign-in ($EnvName)..."
Test-Login
$pool = (Get-StackOutputs)['UserPoolId']

$email = Read-Email
$answer = Read-Host "Type YES to remove $email from the staff of $EnvName"
if ($answer -cne 'YES') { Fail 'Nothing was changed.' }

Say 'Removing the user from the staff group...'
$out = Invoke-Aws cognito-idp admin-remove-user-from-group --user-pool-id $pool --username $email --group-name staf
if ($script:AwsExit -ne 0) { Fail "Could not remove the user from the group: $out" }
Write-Host 'Removed from the staff group.'

Say 'Looking for a Quick user...'
$quickName = $QuickPrefix + $email
# Only users created by this portal (name starts with $QuickPrefix) may ever be deleted.
if (-not $quickName.StartsWith($QuickPrefix)) { Fail 'Refusing to touch a Quick user outside the portal.' }
$null = Invoke-Aws quicksight describe-user --aws-account-id $Account --namespace default --user-name $quickName
if ($script:AwsExit -eq 0) {
    $out = Invoke-Aws quicksight delete-user --aws-account-id $Account --namespace default --user-name $quickName
    if ($script:AwsExit -ne 0) { Fail "Could not delete the Quick user: $out" }
    Write-Host 'Quick user deleted.'
} else {
    Write-Host 'No Quick user for this person. Nothing to delete.'
}

Write-Host ''
Write-Host "$email is no longer staff." -ForegroundColor Green
