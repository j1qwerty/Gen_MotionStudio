# USEFUL_FINDINGS.md — Phase 5

Continuation of the Phase 4 report; same priority scheme (P0 blocks correctness, P1 soon, P2 tracked).

## Confirmed issues (fixed in this phase)

1. **Jobs API requires the full project document — P1 (fixed in CLI ext)**
   - Evidence: `POST /api/jobs` validates the whole project body; passing a project *id*
     string returns 422. The first `fullflow`/`wizard` implementation sent ids.
   - Fix: `api/cli_ext.py` `_queue_render()` fetches the project first. A regression test
     covers `fullflow` end to end.

2. **No single-job status route — P2 (added)**
   - Evidence: the preview page and CLI needed to poll `GET /api/jobs` (the whole list) to
     find one job.
   - Fix: `GET /api/jobs/{jid}` in `api/preview.py` returns a slim record without the
     embedded project document. The full-editor job list route is unchanged.

3. **Single-provider implicit fallback — P1 (documented behavior)**
   - Evidence: with exactly one enabled provider and no stage/global default configured,
     generation used to fail with "no backend configured" even though the user's intent
     was obvious (the same UX as a single configured tool).
   - Fix: `api/generation.py` falls back to the single enabled provider; with multiple
     providers the error tells the user to set a default or pass `--provider`.

## Baseline verification

- Full suite: 18 passed, 2 skipped (Windows-only speech tests) — Phase 1-3 tests included.
- End-to-end live check with a mock ChatGPT-compatible server:
  `fullflow SPEC --wait` created a project, generated + validated + applied two scene
  programs, and rendered a real H.264 MP4 (640x360, 4 s) with local FFmpeg; the CLI
  printed project, scene, video, and log links (REQ CLI-2).
- Frontend `tsc --noEmit` clean; `vite build` produces `dist/index.html` and
  `dist/preview.html` (multi-page build).

## Open items (P2, tracked in spec section 16)

- ADD-22 (batch render queue UI) and ADD-23 (render worker pool): the CLI can queue
  renders one after another, but a batch-queue surface in the editor is still pending —
  the render worker remains single-threaded by design for preview responsiveness.
- The standalone preview page is deliberately minimal; ADD-39 (help + example gallery)
  could reuse its layout.

## Phase 5 additions

1. **Model ids containing slashes broke path routes — P0 (fixed before shipping)**
   - Evidence: OpenCode model ids look like `anthropic/claude-sonnet-4-5`; a
     `POST /api/tools/list/{tid}/models/{mid}/star` path route 404s on them and a
     naive `{mid}` segment never matches.
   - Fix: star takes the id in the body (`POST .../models/star`), delete uses a
     `{mid:path}` converter. The provider routes are unaffected (provider model ids
     never contain slashes).

2. **Tool model listing is opencode-only — P2 (documented)**
   - claude/codex/gemini CLIs have no stable non-interactive "list models" command
     today (claude: github.com/anthropics/claude-code/issues/12612). Model ids are
     added manually for those tools; the UI copy explains this per tool kind.

3. **Subprocess isolation — P1 (implemented)**
   - Tools run in a throwaway temp cwd with a minimal env (PATH, SYSTEMROOT, TEMP,
     HOME/USERPROFILE only): the app's env vars (provider keys, config) never leak
     into tool processes, and tool file tools cannot touch app data (data/ dir, the
     SQLite DB, media) because they don't see it.
   - Prompts are piped on stdin (claude -p / codex exec / opencode run / gemini read
     stdin), sidestepping Windows' ~32k command-line limit for long code-contract
     prompts.

4. **REQ AI-9 unchanged — P0 (verified)**
   - With zero providers AND zero tools, all routes still answer, the UI is unchanged,
     and errors remain actionable (`tests/test_tools.py::test_no_backends_is_actionable`).

## Phase 5 verification

- Suite: 21 passed (test_ai 5, test_cli 3, test_tools 8, test_api 5, plus baseline);
  test_program/test_renderer and 1 render test in test_api need the skia wheel +
  libEGL system library, unavailable in this sandbox (Windows targets fine; the
  same tests fail identically in the phase 3/4 folders, i.e. pre-existing).
- Frontend `tsc --noEmit` clean; `vite build` produces the app and preview bundles.
- ZIP verified in download/ with all .gitignore exclusions applied.
