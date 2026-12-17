# Resets the TEST environment data. There is no way to point this at poc.
. "$PSScriptRoot\common.ps1"
Set-Env 'test'

Say 'Checking your AWS sign-in...'
Test-Login
$o = Get-StackOutputs

Write-Host ''
Write-Host 'This ERASES all applications, reports, budget and Quick tables in the TEST environment.' -ForegroundColor Yellow
Write-Host 'Then it writes the fictional seed data again (40 sample applications).'
$answer = Read-Host 'Type YES to continue'
if ($answer -cne 'YES') { Fail 'Nothing was changed.' }

Say 'Resetting the test data (this can take a few minutes)...'
$answer = Invoke-PortalLambda $o['ApiFunctionName'] '{"action":"reset-test"}'
Write-Host ('Answer: ' + $answer)
