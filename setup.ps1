$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $repoRoot = Split-Path -Parent $PSScriptRoot
    $python = Join-Path $repoRoot '.venv\Scripts\python.exe'
    if (-not (Test-Path $python)) {
        python -m venv (Join-Path $repoRoot '.venv')
        if ($LASTEXITCODE) { throw 'Could not create the Python virtual environment.' }
    }
    & $python -m pip install --disable-pip-version-check -r api\requirements-dev.txt
    if ($LASTEXITCODE) { throw 'Python dependency setup failed.' }
    pnpm --dir web install --frozen-lockfile --allow-build=esbuild
    if ($LASTEXITCODE) { throw 'Web dependency setup failed.' }
    pnpm --dir web run build
    if ($LASTEXITCODE) { throw 'Web build failed.' }
    pnpm --dir web2 install --frozen-lockfile --allow-build=esbuild
    if ($LASTEXITCODE) { throw 'Web2 dependency setup failed.' }
    pnpm --dir web2 run build
    if ($LASTEXITCODE) { throw 'Web build failed.' }
    & $python -c "from api.renderer import available, FFMPEG; print('FFmpeg:', FFMPEG); assert available(), 'Check the FFmpeg path in api/renderer.py'"
    if ($LASTEXITCODE) { throw 'FFmpeg check failed.' }
    Write-Host 'Ready. Use pnpm dev:web, or set MOTIONSTUDIO_FRONTEND=web2 and run pnpm dev.'
} finally { Pop-Location }






