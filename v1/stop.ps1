# Only stop a MotionStudio instance whose launch command and executable match.
$ErrorActionPreference = 'Stop'
$port = Get-NetTCPConnection -LocalPort 8896 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $port) { Write-Host 'MotionStudio is already stopped.'; return }
$owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($port.OwningProcess)"
$parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($owner.ParentProcessId)"
$python = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) '.venv\Scripts\python.exe'
if (($owner.ExecutablePath -ne $python -and $parent.ExecutablePath -ne $python) -or
    $owner.CommandLine -notmatch '(launch\.py|api\.cli serve|uvicorn api\.main:app|-m api\.dev\s*$)') {
    throw 'Port 8896 belongs to a different process. It has been left running.'
}
$jobs = Invoke-RestMethod 'http://127.0.0.1:8896/api/jobs' -TimeoutSec 10
if ($jobs | Where-Object { $_.status -in 'queued','running' }) {
    throw 'Wait for exports to finish or cancel them in Renders before stopping.'
}
Stop-Process -Id $owner.ProcessId
Write-Host 'MotionStudio stopped.'

