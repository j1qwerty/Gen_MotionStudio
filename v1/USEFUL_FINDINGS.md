# MotionStudio v1 findings

## Resolved

- **P1 · Version recovery · Fixed** — In `api/main.py` the library update handler recorded the incoming state as the old version. Restoring could lose the prior code and prompt. Save the existing element before applying edits. The regression in `tests/test_api.py` verifies recovery.
- **P1 · Moved packages · Fixed** — Windows junctions in `web-astra/node_modules` pointed to the previous project after the move. A locked, offline pnpm reinstall relinked the packages under v1. Repeat the relink if moving this directory again. The Python interpreter path did not change.
- **P1 · Independent project data · Fixed** — Running both versions on the original ports could open the wrong database. The v1 runners, origin checks, frontend and CLI now use separate local ports. The v1 store is an independent SQLite backup with a successful integrity check. Back up local media with the database.
- **P2 · Sample audio · Fixed** — The first Solstice score exceeded the synthesis limit for total note time. Shorter tails retain the motif within the existing limit. A 24-second MP4 render at 480 × 270 and 4 fps contained both audio and video.
- **P2 · Palette code · Fixed** — New palettes could inherit a card drawing with no portable color list. The reference endpoint now returns a runnable drawing with a literal colors list. The editor carries that list into the style when the user edits the program. For custom programs without a literal list, edit the structured colors manually.

- **P1 · Windows dev server reload · Fixed** — The standard Uvicorn reloader stopped the frontend on Python edits. Detaching kept the original worker alive without loading the change. The Windows runner now checks API files in `api/dev.py` and restarts just that worker via `run-stack.mjs`. An actual edit produced a clean shutdown and a fresh server process. Use `pnpm dev` to run this workflow.

## Remaining checks

- **P2 · Provider and agent integration · Recommended** — Automated tests mock external calls. The three authenticated CLI tests are opt-in. Validate a small request with the intended account and model before relying on a batch. Generation can incur charges.
- **P2 · Frontend bundle · Recommended** — Vite warns about a minified chunk over 500 kB. The local build succeeds. Consider lazy-loading the code editor and settings if profiling shows slow startup.
- **P2 · Preview fidelity · Recommended** — Browser canvas and local MP4 rendering use separate font and audio implementations. Check an export at delivery resolution, including any Windows speech voices. The sample render verifies timing and streams at reduced resolution only.

---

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

## Phase 5 verify & update — round 1 findings (2026-12-20)

Fixed in this pass (all verified by new/extended tests):

1. **Dialogue generation could not route through an external tool — P0 (fixed)**
   - `POST /api/ai/dialogue` had no `toolId`/`backend` fields, and the Dialogue
     editor's ModelPicker let users pick a tool whose choice was silently dropped.
   - Fix: `DialogueIn` + `generate_dialogue` accept `backend/toolId` and pass them
     into the shared pipeline; Inspector sends `choice.toolId`.
   - Test: `tests/test_tools.py::test_dialogue_generation_routes_through_tool`.

2. **Stage defaults UI could not pick tools despite promising it — P0 (fixed)**
   - ToolsSettings copy said "each stage picks provider or tool", but AiSettings
     StageRow/GlobalDefault only listed providers and hardcoded `backend:"provider"`.
   - Fix: shared `BackendPicker` in AiSettings (backend select → provider-or-tool
     select → model select) for every stage row and the global default.
   - Tests: `test_stage_default_routes_through_tool`, `test_global_default_routes_through_tool`.

3. **Prompts missed the normative Role line — P1 (fixed, spec §7.2 item 1)**
   - All four prompt builders (`build_prompt`, `scene_prompt`, `master_prompt`,
     `dialogue_prompt`) started with `# Task:` and omitted "You are a motion
     graphics programmer working with the MotionStudio code engine."
   - Fix: `ROLE_LINE` constant prepended in all builders. Phase 2 test asserts it.

4. **Frontend generate timeout shorter than tool timeout — P1 (fixed)**
   - `ai.generate` fetch timeout was 360 s while the default tool run is 600 s;
     slow tool runs were aborted client-side while still executing server-side.
   - Fix: 900 s for generate + dialogue, matching the tools API client.

5. **Settings pages: stale state and silent errors — P1 (fixed)**
   - ToolsSettings `load()` closed over a stale `sel` so a newly added tool's models
     never loaded; Tool/Provider forms kept the previous target's values when
     switching edit targets; model add/star/delete and tool delete had no error
     handling (unhandled rejections, no notice).
   - Fix: explicit `load(selId)` after add, `key={editId}` on both forms,
     try/catch + `notice()` on every mutating handler in ToolsSettings and
     AiSettings.

6. **ModelPicker popup had no outside-click/Escape close — P2 (fixed)**

7. **`onManage` always opened the providers page — P2 (fixed)**
   - With a tool selected it now opens the external tools settings instead.

8. **Model-list refresh ignored the tool's own timeout; capability not surfaced — P2 (fixed)**
   - `list_tool_models` used a hardcoded 60 s; now clamps to the tool's
     `timeoutSec` (15..600 s). UI copy/tips now come from the preset's
     `listModels` flag instead of hardcoding "opencode".

9. **Skia-dependent tests broke collection when skia is missing — P1 (fixed)**
   - `tests/test_program.py` imported skia at module level (collection error)
     and `test_api.py`'s render test failed (not skipped) without skia.
   - Fix: guarded imports + `skipIf` with actionable messages; the suite is now
     green with AND without skia (renderer tests skip, 32 passed / 7 skipped
     without; 37 passed / 2 skipped with).

10. **`api/tools.py` defined `ModelIn` after first use and an edit could drop the
    `/status` route — P2 (fixed)** — class moved above the routes; route count
    asserted at 11.

Still recommended (not blocking, tracked for the next pass):

- **R1 Stage/global default selects initialize once (useState)** — after an
  external `load()` refresh the select contents don't re-render saved values
  unless remounted. Now mitigated by `key`-ing rows on data; full fix needs a
  controlled-by-props variant of BackendPicker.
- **R2 Native `window.confirm` for deletions** in settings vs the app's styled
  confirm modal — cosmetic inconsistency.
- **R3 tools_store.update_tool kind change** does not re-derive preset defaults
  (path/modelFlag stay user-set) — intentional (user edits win), documented here.
- **R4 `toolKinds`/`toolsStatus` in `/api/ai/config` are unused by the frontend**
  (dead payload) — keep for API consumers or drop in a later cleanup.

## Phase 5 verify & update — round 2 findings (2026-12-20)

11. **User "extra arguments" were silently dropped for preset tool kinds — P1 (fixed)**
    - `build_command` only applied `tool["args"]` when kind == "custom", but the
      settings UI offers the field for every tool kind. A user adding
      `--strict` to a claude tool got no error and no effect.
    - Fix: user args ride after the preset base args for all kinds.
    - Test: `test_extra_args_and_quoted_tokens`.

12. **Arg splitting kept literal quotes — P1 (fixed)**
    - `_split_args` used a regex that preserved the `"` characters inside
      tokens (`--config "a b.json"` → `"a b.json"`), which no CLI expects.
    - Fix: `shlex.split` (quotes group and are stripped), with a whitespace
      fallback for unbalanced quotes so a typo can never crash a run.

13. **Existence check tested the wrong program for custom templates — P1 (fixed)**
    - `run_tool` checked `tool["path"]`, but with a full command template the
      executed program is the template's first token; a valid path field could
      hide a broken template command until subprocess failure.
    - Fix: check `argv[0]` after building the command.
    - Test: `test_run_checks_actual_template_exe`.

14. **Stage-default selects didn't reflect refreshed values — P2 (fixed)**
    - StageRow/GlobalDefault initialized local state once; after `load()`
      re-fetched config, selects kept stale values. Rows are now keyed on the
      default's identity so a reload remounts them with fresh state.

15. **Live end-to-end smoke added — P2 (implemented)**
    - `scripts/e2e/e2e_phase5_tools.py` boots the real API, registers a fake
      `claude` CLI as a real subprocess tool, and walks configure → test →
      generate → stage-default → CLI status with zero mocks. E2E OK.

Round-2 verification: 39 passed / 2 skipped (37 + 2 new); tsc clean; vite
build clean; e2e green. Suite also green without skia (32 passed / 7
skipped) for environments without the renderer wheel.
