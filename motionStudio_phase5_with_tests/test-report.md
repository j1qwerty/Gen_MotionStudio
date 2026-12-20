# MotionStudio phase 5 test report

Date: 2026-12-20

Python: shared `E:\GenAI\.venv` (Python 3.12.10, pytest 8.4.2)

Node/pnpm: Node 22, pnpm 12.10.1

## Final results

| Check | Result | Details |
|---|---|---|
| Full Python suite (`pnpm test`) | **PASS** | 42 passed, 3 opt-in live tool tests skipped, 0 failed; 19 deprecation warnings. |
| Live app-tool integrations (`pnpm test:live-tools`) | **PASS** | 3 passed. Real OpenCode, Codex, and Antigravity CLIs were called through `/api/tools/list` and `/api/ai/generate`; OpenCode model refresh also passed. |
| Phase 1 (`pnpm test:phase1`) | **PASS** | 9 passed. |
| Phase 2 (`pnpm test:phase2`) | **PASS** | 6 passed. |
| Phase 3 (`pnpm test:phase3`) | **PASS** | 5 passed. |
| Phase 4 (`pnpm test:phase4`) | **PASS** | 6 passed. |
| Phase 5 (`pnpm test:phase5`) | **PASS** | 15 passed. |
| TypeScript (`pnpm check`) | **PASS** | `tsc --noEmit`. |
| Frontend build (`pnpm build`) | **PASS** | Main app and preview bundles built. |
| Browser smoke (`pnpm smoke`) | **PASS** | Run against production preview at port 4174. Chrome opened all eight left navigation sections in Code mode, confirmed the live canvas, saved through the API, previewed/reset a patch, and checked export readiness. No browser console or page errors. |
| `pnpm dev` stack | **PASS** | API health returned FFmpeg available; Vite returned HTTP 200. |
| `pnpm start` stack | **PASS** | API health returned FFmpeg available; React preview returned HTTP 200 on port 4174. |

## CLI, API, and live model checks

The automated suite includes API tests in `tests/test_api.py` and command-line tests in `tests/test_cli.py`. `tests/test_tools.py` covers tool configuration, model management, and output parsing, but mocks subprocess calls. It does not authenticate with external providers or make live model requests.

Live CLI checks completed after the automated suite:

| Check | Result | Details |
|---|---|---|
| OpenCode CLI | **PASS** | OpenCode v2.0.22 authenticated. The current free DeepSeek model, `opencode/deepseek-v4.1-flash-free`, returned `OK`. |
| Antigravity CLI | **PASS** | Installed CLI v1.6.1 and authenticated. `agy models` listed 8 variants across Gemini Helium and Gemini Hydrogen. All 8 returned `OK` to a short prompt. |
| Antigravity allowance | **PASS** | `agy usage` reported 28% weekly and 99% five-hour model allowance remaining after the checks. |
| Codex CLI | **PASS** | Codex CLI v0.179.0-alpha.5.1 is signed in with ChatGPT auth. Its catalog lists 13 models, including `gpt-6-luna`. A one-word response test with Luna at low reasoning returned `OK`. |
| Codex subscription tier | **Not exposed by CLI** | The CLI reports login state and model catalog but no plan name or remaining subscription quota. No subscription tier is inferred from the successful auth check. |

The live test file is `tests/test_live_tools.py`. It configures each CLI through the app's tool API and calls the shared generation endpoint, checking the backend, tool id, model id, and returned marker. OpenCode model refresh is included. The normal suite skips the three network-backed cases unless `MOTIONSTUDIO_LIVE_TOOL_TESTS=1` is set. Run them with `pnpm test:live-tools`.

The first live run exposed several app integration problems. The subprocess environment omitted the user's XDG paths, so OpenCode lost its D: auth and model catalog. Its `models` command also returned an empty list when run from the isolated temp directory. The runner now passes through XDG and Codex home variables, and model discovery runs from the app root. Antigravity requires `--model` rather than `-m`, so its preset now uses the accepted flag. Codex app calls now use an ephemeral read-only run and skip the git-repository check because the runner uses an isolated temp directory. All three live app-path tests passed after these fixes.

The model checks confirm account access and basic response generation. They do not measure model quality or every model capability.

## Failures found and fixes applied

The first full test run had five failures. All were reproduced, fixed, and verified by the final green run.

1. **Three render paths passed `WindowsPath` to Skia.** `skia.Typeface.MakeFromFile` expects a string path, so Windows raised a `TypeError` while rendering text. The renderer now converts the path with `str(path)` before calling Skia.
2. **One render test could not find ffprobe.** FFmpeg is installed outside PATH at `E:\programs\ffmpeg\ffmpeg-9.1-essentials_build\bin`; `test_program.py` assumed `ffprobe` was on PATH. It now falls back to `ffprobe.exe` beside the renderer's configured FFmpeg executable.
3. **One custom-tool test lost Windows path separators.** POSIX `shlex` treated backslashes in `D:\...` paths as escape characters, making the executable path nonexistent. The argument splitter now disables backslash escaping on Windows while retaining quote grouping.
4. **Production preview saves were rejected.** The local-origin guard and CORS configuration allowed ports 5173 and 8877 but omitted the production preview port 4174. Both now allow 4174, with a regression test confirming the preview origin can call the API.
5. **Code mode hid its navigation panels and canvas preview.** It replaced the standard panels, inspector, timeline, and stage while leaving the navigation buttons visible. Code mode now renders the regular panels and timeline with the editable project element list and live scene preview.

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
