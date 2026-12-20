$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Test-Path '.venv\Scripts\python.exe')) {
        python -m venv .venv
        if ($LASTEXITCODE) { throw 'Could not create the Python virtual environment.' }
    }
    & .\.venv\Scripts\python.exe -m pip install --disable-pip-version-check -r api\requirements.txt
    if ($LASTEXITCODE) { throw 'Python dependency setup failed.' }
    npm.cmd --prefix web ci --no-fund --no-audit
    if ($LASTEXITCODE) { throw 'Web dependency setup failed.' }
    npm.cmd --prefix web run build
    if ($LASTEXITCODE) { throw 'Web build failed.' }
    & .\.venv\Scripts\python.exe -c "from api.renderer import available, FFMPEG; print('FFmpeg:', FFMPEG); assert available(), 'Check the FFmpeg path in api/renderer.py'"
    if ($LASTEXITCODE) { throw 'FFmpeg check failed.' }
    Write-Host 'Ready. Run .\start.bat to open MotionStudio.'
} finally { Pop-Location }

