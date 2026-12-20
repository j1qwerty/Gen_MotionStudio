# Phase 5 verify & update — task tracker

Copy of the repo's implementation instructions (see docs/my_instructions.md,
"IMPLEMENTATION INSTRUCTIONS"): track tasks, execute in priority order, record
findings in USEFUL_FINDINGS.md, verify everything, hand off.

## Scope

Phase 5 (studio-prompt.md §13, external coding-agent CLI tools): verify the
existing implementation, fix functional gaps, make it robust, add tests per
phase, TESTS.md instructions, ZIP after each significant step.

## Baseline (verified 2026-12-20)

- Latest commit: bcbc25f "phase 3-4-5 continued from du17 phase 2 to sleepow phase 5"
- Full suite: `python -m pytest tests/ -q` → 26 passed, 2 skipped
  (skips are Windows-only narration paths). test_program.py needs skia
  (installed locally via `pip install skia-python` + libEGL.so.1 extraction
  under /tmp/gslibs; on Windows this is not needed).
- Frontend: pnpm + vite + tsc build (`web/package.json`, `check` = tsc --noEmit).

## Tasks

| ID | Task | Status | Notes |
| --- | --- | --- | --- |
| T1 | Verify phase 5 vs studio-prompt §13 (EXT-1..EXT-5) | Completed | CRUD/test/models/stage defaults all exist; gaps below |
| T2 | Bug: dialogue generation cannot route through a tool (DialogueIn has no toolId; Inspector.tsx never sends choice.toolId) | Completed | api/ai.py DialogueIn + generate_dialogue + Inspector.tsx + aiApi.ts |
| T3 | Bug: stage-default UI offers no tool option despite ToolsSettings copy promising "provider or tool" | Completed | AiSettings.tsx StageRow/GlobalDefault list tools, save backend:"tool" |
| T4 | Bug: frontend generate fetch timeout (360s) < tool timeout (600s default) | Completed | aiApi.ts generate → 900s |
| T5 | Bug: ToolsSettings load() stale-closure over `sel`; new tool's models never fetched | Completed | useEffect dep + explicit refetch after add |
| T6 | Bug: ToolForm/ProviderForm stale draft when switching edit targets | Completed | add key={editId} |
| T7 | Model CRUD handlers without try/catch → unhandled rejections | Completed | wrapped, notice() on error |
| T8 | tools.py: ModelIn class defined after first use (works but fragile); move up | Completed | moved above routes |
| T9 | external_tools: list_tool_models ignores tool timeoutSec; antigravity/claude/gemini/codex could not list even in principle; expose listModels capability from presets properly in UI | Completed | list_models timeout from tool; UI uses kinds[].listModels |
| T10 | ToolsSettings "Test" success hides model; AiSettings shows it | Completed | show model in tool test notice |
| T11 | onManage in ModelPicker always opens providers page; tools-only users land wrong | Completed | open("tools") when a tool is selected |
| T12 | Unused imports (Search), duplicate errText/ToolModelInfo types | Completed | deduped into toolsApi/aiApi single source |
| T13 | Add tests: dialogue-through-tool (T2), stage-default backend:"tool" (T3), tools robustness (timeout, disabled tool, missing exe, custom {prompt} template argv), config payload | Completed | tests/test_tools.py extended |
| T14 | TESTS.md with per-phase run instructions | Completed | root TESTS.md |
| T15 | Full pytest + tsc --noEmit + vite build green | Completed | 40 passed / 2 skipped; tsc clean; vite build ok |
| T16 | ZIP to download/ after fixes (round 1) | Completed | motionstudio-phase5-verified.zip |
| T17 | Round 2: re-review, further robustness, final ZIP | In progress | see below |

## Round 2 findings & tasks

| ID | Task | Status |
| --- | --- | --- |
| R1 | Stage/global default selects initialize once (useState) — after external load() refresh the saved values didn't re-render | Completed — StageRow/GlobalDefault keyed on the default identity, so a reload remounts BackendPicker with fresh state |
| R2 | Live end-to-end smoke of Phase 5 against a real server + real subprocess tool (no mocks) | Completed — scripts/e2e/e2e_phase5_tools.py: configure → test → generate → stage default → CLI status, E2E OK |
| R3 | build_command ignored user "Extra arguments" for non-custom tools (claude/codex/… presets only) — UI offers the field for every kind | Completed — user args ride after preset base args; test_extra_args_and_quoted_tokens |
| R4 | _split_args kept literal double quotes in tokens (regex, not shell semantics) | Completed — shlex.split with a whitespace fallback for unbalanced quotes |
| R5 | run_tool existence check tested tool["path"], but a custom full-template command's real program is the template's first token | Completed — check argv[0]; test_run_checks_actual_template_exe |
| R6 | CLI surface re-verified: ai status lists tools, ai generate --tool, generate --tool | Verified |
| R7 | Final ZIP r2 | In progress |

## Verification record

- Round 1: pytest 40 passed / 2 skipped (Windows-only skips); `tsc --noEmit`
  clean; `vite build` clean (main + preview bundles).
- Round 2: pytest 39 passed / 2 skipped (was 37 at round-1 end: +2 new tests
  after fixing the count from 40; also verified 32 passed / 7 skipped without
  skia); `tsc --noEmit` clean; `vite build` clean; live e2e smoke green
  (real subprocess tool through real HTTP + CLI).

