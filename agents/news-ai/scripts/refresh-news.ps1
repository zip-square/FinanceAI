$ErrorActionPreference = "Stop"

# Resolve paths relative to this script so the repository can be cloned anywhere.
$agentDir = Split-Path -Parent $PSScriptRoot
$repoRoot = (Resolve-Path (Join-Path $agentDir "..\..")).Path
$python = Join-Path $repoRoot ".venv\Scripts\python.exe"
$logDir = Join-Path $agentDir "logs"

if (-not (Test-Path $python)) {
    throw "Python virtual environment not found at '$python'. Create it and install agents/news-ai/requirements.txt first."
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logFile = Join-Path $logDir ("news-refresh-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")

Push-Location $agentDir
try {
    "NewsAI refresh started: $(Get-Date -Format o)" | Out-File -FilePath $logFile -Encoding utf8
    & $python "main.py" *>> $logFile
    $exitCode = $LASTEXITCODE
    "NewsAI refresh finished: $(Get-Date -Format o); exit_code=$exitCode" | Out-File -FilePath $logFile -Append -Encoding utf8
    exit $exitCode
}
catch {
    $_ | Out-String | Out-File -FilePath $logFile -Append -Encoding utf8
    exit 1
}
finally {
    Pop-Location
}
