$ErrorActionPreference = "Stop"

$BackendDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Workspace = Split-Path -Parent (Split-Path -Parent $BackendDir)
$Python = Join-Path $Workspace ".venv-aqua\Scripts\python.exe"
$UserKey = [Environment]::GetEnvironmentVariable("OPENAI_API_KEY", "User")
$DashScopeKey = [Environment]::GetEnvironmentVariable("DASHSCOPE_API_KEY", "User")

if (-not (Test-Path -LiteralPath $Python)) {
    throw "Python environment not found: $Python"
}

if ($DashScopeKey) {
    $env:DASHSCOPE_API_KEY = $DashScopeKey
    $env:AI_PROVIDER = "qwen"
    $env:QWEN_BASE_URL = "https://ws-su9w9wa5d4e1bohy.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
}
elseif ($UserKey) {
    $env:OPENAI_API_KEY = $UserKey
    $env:AI_PROVIDER = "openai"
    $env:HTTP_PROXY = "http://127.0.0.1:10809"
    $env:HTTPS_PROXY = "http://127.0.0.1:10809"
}
else {
    $env:AI_PROVIDER = "qwen"
}

$env:GPT_SOVITS_HOME = Join-Path $Workspace "GPT-SoVITS"
$env:NO_PROXY = "127.0.0.1,localhost"
$env:PYTHONUTF8 = "1"
$env:MPLCONFIGDIR = Join-Path $BackendDir ".matplotlib"

Set-Location (Join-Path $Workspace "GPT-SoVITS")
& $Python -m uvicorn app:app `
    --app-dir $BackendDir `
    --host 127.0.0.1 `
    --port 8765
