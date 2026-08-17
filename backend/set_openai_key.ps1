$ErrorActionPreference = "Stop"

Write-Host "OpenAI API key setup for Kurisu Wallpaper" -ForegroundColor Cyan
Write-Host "Paste the complete key below. Input is hidden and is never written to the project." -ForegroundColor Gray

$secureKey = Read-Host "OPENAI_API_KEY" -AsSecureString
$keyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)

try {
    $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPtr)
    if ([string]::IsNullOrWhiteSpace($plainKey) -or -not $plainKey.StartsWith("sk-") -or $plainKey.Length -lt 20) {
        throw "The value does not look like a complete OpenAI API key."
    }

    [Environment]::SetEnvironmentVariable("OPENAI_API_KEY", $plainKey, "User")
    Write-Host "OPENAI_API_KEY was saved to your Windows user environment." -ForegroundColor Green
    Write-Host "Restart Codex before running the conversation bridge." -ForegroundColor Yellow
}
finally {
    if ($keyPtr -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPtr)
    }
    $plainKey = $null
    $secureKey = $null
}

Read-Host "Press Enter to close"
