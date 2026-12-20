# MotionStudio phase 5 test report

Date: 2026-12-20

Python: shared `E:\GenAI\.venv` (Python 3.12.10, pytest 8.4.2)

Node/pnpm: Node 22, pnpm 12.10.1

## Final results

| Check | Result | Details |
|---|---|---|
| Full Python suite (`pnpm test`) | **PASS** | 41 passed, 0 failed; 15 deprecation warnings. |
| Phase 1 (`pnpm test:phase1`) | **PASS** | 9 passed. |
| Phase 2 (`pnpm test:phase2`) | **PASS** | 6 passed. |
| Phase 3 (`pnpm test:phase3`) | **PASS** | 5 passed. |
| Phase 4 (`pnpm test:phase4`) | **PASS** | 6 passed. |
| Phase 5 (`pnpm test:phase5`) | **PASS** | 15 passed. |
| TypeScript (`pnpm check`) | **PASS** | `tsc --noEmit`. |
| Frontend build (`pnpm build`) | **PASS** | Main app and preview bundles built. |
| Browser smoke (`pnpm smoke`) | **PASS** | Chrome opened the editor, switched scenes/panels, generated a prompt, previewed/reset a patch, and checked export readiness. No browser console or page errors. |
| `pnpm dev` stack | **PASS** | API health returned FFmpeg available; Vite returned HTTP 200. |
| `pnpm start` stack | **PASS** | API health returned FFmpeg available; React preview returned HTTP 200 on port 4174. |

## Failures found and fixes applied

The first full test run had five failures. All were reproduced, fixed, and verified by the final green run.

1. **Three render paths passed `WindowsPath` to Skia.** `skia.Typeface.MakeFromFile` expects a string path, so Windows raised a `TypeError` while rendering text. The renderer now converts the path with `str(path)` before calling Skia.
2. **One render test could not find ffprobe.** FFmpeg is installed outside PATH at `E:\programs\ffmpeg\ffmpeg-9.1-essentials_build\bin`; `test_program.py` assumed `ffprobe` was on PATH. It now falls back to `ffprobe.exe` beside the renderer's configured FFmpeg executable.
3. **One custom-tool test lost Windows path separators.** POSIX `shlex` treated backslashes in `D:\...` paths as escape characters, making the executable path nonexistent. The argument splitter now disables backslash escaping on Windows while retaining quote grouping.

The browser smoke test also had stale selectors: it targeted an inaccessible nested dialog button by role, chose an ambiguous `Code` button, expected plural “changes” for a singular patch, and assumed a fixed scene ID after reset. The smoke test now scopes controls to the workspace, selects the navigation Code button explicitly, matches the current status wording, and verifies the temporary patch text is gone after Reset.

## Remaining warnings (not failures)

- Starlette warns that its current `TestClient` integration with `httpx` is deprecated. Migrate the test client to the supported `httpx2` integration when convenient.
- FastAPI warns that `@app.on_event("startup")` is deprecated. Move startup work to an application lifespan handler.
- Vite warns that `Library.tsx` is both dynamically and statically imported, so it stays in the main chunk, and that the main bundle exceeds 500 kB. Split the shared library imports or tune `build.rollupOptions.output.manualChunks` if load performance becomes a concern.

## Reproduction commands

Run from `E:\GenAI\MotionStudio\motionStudio_phase5_with_tests`:

```powershell
pnpm test
pnpm test:phases
pnpm check
pnpm build
# with `pnpm dev` running in another terminal
pnpm smoke
```
