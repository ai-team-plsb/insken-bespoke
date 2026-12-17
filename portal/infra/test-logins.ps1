# Test logins (test environment only). Windows PowerShell 5.1.
# Needs common.ps1 (Invoke-Aws, Fail). Dot-source it after common.ps1.

# Uniform random number 0..($max-1) from the operating system's cryptographic source.
function Get-CryptoIndex([System.Security.Cryptography.RandomNumberGenerator]$rng, [int]$max) {
    $buf = New-Object byte[] 4
    $limit = [uint32]::MaxValue - ([uint32]::MaxValue % [uint32]$max) - 1
    do {
        $rng.GetBytes($buf)
        $n = [BitConverter]::ToUInt32($buf, 0)
    } while ($n -gt $limit)
    return [int]($n % [uint32]$max)
}

# 20 characters: at least one upper case, one lower case and one digit. No symbols, so no quoting trouble.
function New-LoginPassword {
    $upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; $lower = 'abcdefghijkmnopqrstuvwxyz'; $digit = '23456789'
    $all = $upper + $lower + $digit
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $c = New-Object System.Collections.Generic.List[char]
        $c.Add($upper[(Get-CryptoIndex $rng $upper.Length)])
        $c.Add($lower[(Get-CryptoIndex $rng $lower.Length)])
        $c.Add($digit[(Get-CryptoIndex $rng $digit.Length)])
        while ($c.Count -lt 20) { $c.Add($all[(Get-CryptoIndex $rng $all.Length)]) }
        for ($i = $c.Count - 1; $i -gt 0; $i--) {
            $j = Get-CryptoIndex $rng ($i + 1)
            $t = $c[$i]; $c[$i] = $c[$j]; $c[$j] = $t
        }
        return (-join $c)
    } finally { $rng.Dispose() }
}

# Sets a permanent password. The password goes through a temporary file, not the command line,
# and is hidden if a message ever has to be shown.
function Set-LoginPassword([string]$pool, [string]$email, [string]$password) {
    $f = Join-Path (Join-Path $InfraDir '.build') 'setpw.json'
    $body = @{ UserPoolId = $pool; Username = $email; Password = $password; Permanent = $true } | ConvertTo-Json -Compress
    try {
        [System.IO.File]::WriteAllText($f, $body, (New-Object System.Text.UTF8Encoding($false)))
        $out = Invoke-Aws cognito-idp admin-set-user-password --cli-input-json ('file://' + ($f -replace '\\', '/'))
    } finally {
        if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force }
    }
    if ($script:AwsExit -ne 0) { Fail ("Could not set the password of $email`: " + $out.Replace($password, '***')) }
}

# Creates the two shared test logins when missing and writes infra\.build\test-logins.txt.
# Users exist and the file exists: nothing is touched.
# File missing, or a user missing: every login is (re)written, so the file always matches the pool.
function Initialize-TestLogins([string]$pool, [string]$portalUrl) {
    $logins = @(
        @{ Email = 'pemohon.ujian@example.com'; Staf = $false; Label = 'Pemohon' },
        @{ Email = 'staf.ujian@example.com';    Staf = $true;  Label = 'Staf' }
    )
    $file = Join-Path (Join-Path $InfraDir '.build') 'test-logins.txt'
    $anyMissing = $false
    foreach ($l in $logins) {
        $out = Invoke-Aws cognito-idp admin-get-user --user-pool-id $pool --username $l.Email
        if ($script:AwsExit -eq 0) { $l.Exists = $true }
        elseif ($out -match 'UserNotFoundException') { $l.Exists = $false; $anyMissing = $true }
        else { Fail "Could not look up $($l.Email): $out" }
    }
    if ((Test-Path -LiteralPath $file) -and -not $anyMissing) {
        Write-Host "Both test logins exist and the logins file exists. Left alone."
        return
    }
    $lines = @('SEMy Portal TEST logins. Fictional data only. Do not share. Not saved in git.', '', "Portal address: $portalUrl", '')
    foreach ($l in $logins) {
        if (-not $l.Exists) {
            $out = Invoke-Aws cognito-idp admin-create-user --user-pool-id $pool --username $l.Email --user-attributes "Name=email,Value=$($l.Email)" "Name=email_verified,Value=true" --message-action SUPPRESS
            if ($script:AwsExit -ne 0) { Fail "Could not create $($l.Email): $out" }
            Write-Host "Created login $($l.Email)."
        } else {
            Write-Host "Login $($l.Email) exists. Setting a new password."
        }
        $pw = New-LoginPassword
        Set-LoginPassword $pool $l.Email $pw
        if ($l.Staf) {
            $out = Invoke-Aws cognito-idp admin-add-user-to-group --user-pool-id $pool --username $l.Email --group-name staf
            if ($script:AwsExit -ne 0) { Fail "Could not add $($l.Email) to the group staf: $out" }
        }
        $lines += "$($l.Label): $($l.Email)"
        $lines += "Password: $pw"
        $lines += ''
        $pw = $null
    }
    [System.IO.File]::WriteAllText($file, ($lines -join "`r`n"), (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Logins and passwords are in: $file" -ForegroundColor Green
}
