$ErrorActionPreference = "Stop"

Write-Host "Qwen API key setup for Kurisu Wallpaper" -ForegroundColor Cyan
Write-Host "Paste the complete DashScope API key below. Input is hidden." -ForegroundColor Gray

$secureKey = Read-Host "DASHSCOPE_API_KEY" -AsSecureString
$keyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)

try {
    $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPtr)
    if ([string]::IsNullOrWhiteSpace($plainKey) -or -not $plainKey.StartsWith("sk-") -or $plainKey.Length -lt 20) {
        throw "The value does not look like a complete DashScope API key."
    }

    [Environment]::SetEnvironmentVariable("DASHSCOPE_API_KEY", $plainKey, "User")
    Write-Host "DASHSCOPE_API_KEY was saved to your Windows user environment." -ForegroundColor Green
}
finally {
    if ($keyPtr -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPtr)
    }
    $plainKey = $null
    $secureKey = $null
}

Read-Host "Press Enter to close"
