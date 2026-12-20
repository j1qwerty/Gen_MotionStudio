$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    $python = Join-Path $repoRoot '.venv\Scripts\python.exe'
    if (-not (Test-Path $python)) {
        python -m venv (Join-Path $repoRoot '.venv')
        if ($LASTEXITCODE) { throw 'Could not create the Python virtual environment.' }
    }
    & $python -m pip install --disable-pip-version-check -r api\requirements-dev.txt
    if ($LASTEXITCODE) { throw 'Python dependency setup failed.' }
    pnpm --dir web-astra install --frozen-lockfile --allow-build=esbuild
    if ($LASTEXITCODE) { throw 'Web dependency setup failed.' }
    pnpm --dir web-astra run build
    if ($LASTEXITCODE) { throw 'Web build failed.' }
    & $python -c "from api.renderer import available, FFMPEG; print('FFmpeg:', FFMPEG); assert available(), 'Check the FFmpeg path in api/renderer.py'"
    if ($LASTEXITCODE) { throw 'FFmpeg check failed.' }
    Write-Host 'Ready. Run pnpm dev for API + React development, or pnpm start for the built app.'
} finally { Pop-Location }

