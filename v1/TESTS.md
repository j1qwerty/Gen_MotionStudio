# MotionStudio — test guide

Every phase of the studio-prompt plan has its own tests and can be run on its
own. Backend tests live in `tests/` (pytest), frontend checks in `web-astra/`
(TypeScript + build), plus an optional browser smoke test.

## Requirements (one-time)

Backend (shared Python 3.12 environment):

```bash
Set-Location E:\GenAI\MotionStudio\v1
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
```

The renderer tests additionally need `skia-python` (already in
`api/requirements.txt`). On a minimal Linux box you may also need the EGL/GL
system libraries (`libegl1`, `libgl1`); on Windows the pip wheel is
self-contained. **Without skia the suite still runs green** — renderer tests
auto-skip with a clear reason; everything else (API, AI, tools, CLI, assets)
works without it.

Setup installs both runtime and test Python dependencies and the locked frontend dependencies with pnpm.

## Run everything

```powershell
pnpm test
pnpm check
pnpm build
```

Run all backend phase groups separately with:

```powershell
pnpm test:phases
```

`pnpm test` uses `E:\GenAI\.venv`; it does not depend on an activated shell environment.

## Run one phase

Phases map to `docs/studio-prompt.md` §15. Each phase has a marker, a file,
and (except phase 1, which is the core app) a single dedicated file:

| Phase | Content (marker) | Command | File(s) |
| --- | --- | --- | --- |
| 1 | Core app: API, project model, engine, prompts | `pnpm test:phase1` | `tests/test_api.py`, `tests/test_program.py`, `tests/test_renderer.py` |
| 2 | Built-in starter assets | `pnpm test:phase2` | `tests/test_phase2_assets.py` |
| 3 | LLM API providers, models, per-stage defaults | `pnpm test:phase3` | `tests/test_ai.py` |
| 4 | Generation CLI + standalone preview | `pnpm test:phase4` | `tests/test_cli.py` |
| 5 | External coding-agent CLI tools | `pnpm test:phase5` | `tests/test_tools.py` |

Single-file equivalents (same thing, no markers needed):

```powershell
pnpm test:phase1
pnpm test:phase2
pnpm test:phase3
pnpm test:phase4
pnpm test:phase5
```

The phase → file mapping is defined in `tests/conftest.py`
(`pytest_collection_modifyitems`); add new files there when you add tests.

## What each phase's tests cover

**Phase 1 — core app** (`test_api.py`, `test_program.py`, `test_renderer.py`)
project CRUD/revisions/assets/validation, render job queue, sandboxed program
engine (AST whitelist, limits, determinism), Skia painting, prompt builders,
master/scene/element prompt anatomy, and the JSON-patch validate → preview →
diff → apply loop. Renderer parts skip without skia.

**Phase 2 — starter assets** (`test_phase2_assets.py`)
the required asset counts (40 styles, 10+10+10+10 characters, 20 effects,
20 animations, sounds with procedural code **and** external-generation
prompts, ≥20 palettes), every asset carries its generation prompt + final
code (REQ PROMPT-4), prompts follow the §7.2 anatomy (role line first), all
asset code compiles, ids are unique/deterministic.

**Phase 3 — LLM API** (`test_ai.py`)
provider CRUD with masked keys, model fetch/merge/star/search, connection
test, per-stage + global defaults, generation through the shared pipeline,
REQ AI-9 graceful degradation with zero providers.

**Phase 4 — CLI + preview** (`test_cli.py`)
the CLI command surface (project create/open, element generate per kind,
render, status, bundle export), preview routes for every element kind,
preview links in CLI output.

**Phase 5 — external tools** (`test_tools.py`)
tool CRUD + kind presets, test invocation, model manager parity with
providers (REQ EXT-4), claude/codex/opencode output parsing, generation
routed through a tool with the same not-applied guarantees (REQ EXT-3),
stage/global defaults with `backend: "tool"`, dialogue generation through a
tool, custom `{prompt}` templates, disabled-tool/timeout error paths, model
listing capability + timeout, and REQ AI-9 with zero tools and zero
providers. All subprocess calls are mocked — no real CLI needs to be
installed.

## Live external CLI integration (opt-in)

`pnpm test:live-tools` runs three real integrations through the app's FastAPI
tool-configuration and AI-generation routes. It invokes the installed OpenCode,
Codex, and Antigravity CLIs with their user-profile authentication. OpenCode's
model-refresh route is also checked. The default `pnpm test` suite skips these
network and account-dependent cases.

The live tests use the free OpenCode DeepSeek model, `gpt-6-luna` with low
reasoning for Codex, and `gemini-helium-low` for Antigravity. Keep those CLIs
installed and logged in before running the opt-in command. Each test uses a
temporary app settings database and asks the model to return a short marker.
No project files or app data are sent to the tools.

## Frontend checks

```powershell
pnpm check
pnpm build
```

## Browser smoke test

Run `pnpm dev`, then `pnpm smoke` in a second PowerShell window in v1. Playwright Core drives installed Microsoft Edge at http://127.0.0.1:5196 against the API on port 8896. The test checks timecode advancement, the code editor, library previews, character insertion into a sample project, invalid JSON rejection, Python preview, whole-video review, selective application, palette preview, prompt context and WAV synthesis. Project writes are intercepted. Screenshots go in `data/qa/`. No AI generation is requested.

## Writing new tests

- Give the file a phase mapping in `tests/conftest.py` (or use
  `@pytest.mark.phaseN` directly — markers are registered there).
- Keep per-phase files separate so the user can run exactly one phase.
- Mock external processes/providers (see `_patch_run` in
  `tests/test_tools.py`); tests must not need claude/codex/opencode, network,
  or API keys.
- Renderer-dependent tests: probe for skia like `tests/test_api.py` does and
  `skipIf` with an actionable message.
- Live CLI tests must be opt-in and must exercise the app's real HTTP tool and
  generation routes. Do not mock subprocesses in `tests/test_live_tools.py`.
