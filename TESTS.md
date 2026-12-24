# MotionStudio — test guide

Backend tests live in `tests/`. Frontend checks run independently in `web/` and `web2/`.

## Setup

From the repository root run `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1`. This installs Python dependencies into the shared `E:\GenAI\.venv` and runs frontend setup and builds.

## Commands

- `pnpm test` runs the backend pytest suite.
- `pnpm check` type-checks both frontends.
- `pnpm build` builds both frontends.
- `pnpm check:web2` and `pnpm build:web2` target web2 only.
- `pnpm test:phases` runs the historical backend phase groups.
- `pnpm test:live-tools` invokes authenticated external coding tools and is opt-in.
- `pnpm smoke` drives the running API and default web UI with Playwright.

Start the default app with `pnpm dev:web` before the smoke test. Run the commands from the repository root.

The copied app suite last passed 43 tests with three live CLI tests skipped. Python emits existing FastAPI and Starlette deprecation warnings. Rerun checks after dependency installation or code changes.
