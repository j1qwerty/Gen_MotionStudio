# MotionStudio

The app formerly lived in `app/`. Its API, tests, documentation, and two frontend applications now live at the repository root.

## Frontends

- **web** — [original React/Vite studio](web/). This is the first frontend.
- **web2** — [second React/Vite studio](web2/). This is the newer code-first interface.

## Run

Run setup once from the repository root with `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1`. To develop, use `pnpm dev:web` for web. For web2, run `$env:MOTIONSTUDIO_FRONTEND="web2"` then `pnpm dev` in PowerShell. The API and selected frontend start together. Vite uses ports 5173 for web and 5175 for web2. The API uses port 8877.

Run `pnpm build` or `pnpm check` for both frontends. Use `pnpm build:web2` and `pnpm check:web2` for only the second frontend. Start the built default web app with `pnpm start` or `start.bat`.

See [API documentation](API.md), [tests](TESTS.md), and [product requirements](docs/studio-prompt.md).