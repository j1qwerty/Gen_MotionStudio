# MotionStudio

MotionStudio has three maintained runnable versions:

- [`v0`](v0/README.md) — previous baseline.
- [`motionStudio_phase1-2`](motionStudio_phase1-2/README.md) — earlier milestone.
- [`motionStudio_phase5_with_tests`](motionStudio_phase5_with_tests/README.md) — latest app, with the full test suite.

The `motionStudio_phase3`, `motionStudio_phase4`, and `motionStudio_phase5` folders are archived milestones. Use `motionStudio_phase5_with_tests` for current work.

All three runnable versions use the shared Python environment at `E:\GenAI\.venv`. Frontend installs use pnpm and each version has its own `web\pnpm-lock.yaml`.

## Start v0 or phase 1–2

Run setup once from the version folder, then start the built app:

```powershell
Set-Location E:\GenAI\MotionStudio\v0
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
.\start.bat
```

For phase 1–2, use `E:\GenAI\MotionStudio\motionStudio_phase1-2` instead. Both open `http://127.0.0.1:8877`.

## Start the latest phase 5 with tests

```powershell
Set-Location E:\GenAI\MotionStudio\motionStudio_phase5_with_tests
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
pnpm dev
```

`pnpm dev` starts the API with reload and the React/Vite development server at `http://127.0.0.1:5173`. `pnpm start` starts the API and the built React preview at `http://127.0.0.1:4174`; build first with `pnpm build`. Stop either command with Ctrl+C.

## Tests

From `motionStudio_phase5_with_tests`, run `pnpm test` for the full Python suite, `pnpm test:phases` for phase 1–5 groups, `pnpm check` for TypeScript, and `pnpm build` for production bundles. The browser smoke test is `pnpm smoke` and requires Chrome plus a running API.
