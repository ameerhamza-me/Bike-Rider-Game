$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "DESI RIDER: configure server-only Supabase key"
Write-Host "Open your Supabase project Settings > API Keys > Secret keys."
Write-Host "Copy the sb_secret_ key. Paste it here only, not in chat or frontend."
$secure = Read-Host "Paste the Supabase SECRET key (hidden)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
 $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
 if ($key -notmatch '^sb_secret_[A-Za-z0-9_-]+$' -and $key -notmatch '^eyJ[A-Za-z0-9_.-]+$') {
   throw "Invalid secret key format. Use the Secret key, not the Publishable key."
 }
 $envPath = Join-Path $PSScriptRoot ".env.local"
 if (Test-Path $envPath) {
   $existing = @(Get-Content $envPath | Where-Object {$_ -notmatch '^SUPABASE_SECRET_KEY='})
 } else { $existing = @() }
 $existing += "SUPABASE_SECRET_KEY=$key"
 [IO.File]::WriteAllLines($envPath, [string[]]$existing, [Text.UTF8Encoding]::new($false))
 Write-Host "Configuration saved locally. Keep .env.local private."
} finally {
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
 Remove-Variable -Name key -ErrorAction SilentlyContinue
}
