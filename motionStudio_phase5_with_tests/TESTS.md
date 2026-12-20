# MotionStudio — test guide

Every phase of the studio-prompt plan has its own tests and can be run on its
own. Backend tests live in `tests/` (pytest), frontend checks in `web/`
(TypeScript + build), plus an optional browser smoke test.

## Requirements (one-time)

Backend (Python 3.11+):

```bash
pip install -r api/requirements.txt
```

The renderer tests additionally need `skia-python` (already in
`api/requirements.txt`). On a minimal Linux box you may also need the EGL/GL
system libraries (`libegl1`, `libgl1`); on Windows the pip wheel is
self-contained. **Without skia the suite still runs green** — renderer tests
auto-skip with a clear reason; everything else (API, AI, tools, CLI, assets)
works without it.

Frontend (Node 18+, pnpm):

```bash
cd web && pnpm install
```

## Run everything

```bash
python -m pytest tests/ -q
```

Expected: `37 passed, 2 skipped` (skips are Windows-only narration tests on
non-Windows machines; on Windows everything passes).

## Run one phase

Phases map to `docs/studio-prompt.md` §15. Each phase has a marker, a file,
and (except phase 1, which is the core app) a single dedicated file:

| Phase | Content (marker) | Command | File(s) |
| --- | --- | --- | --- |
| 1 | Core app: API, project model, engine, prompts | `python -m pytest tests/ -m phase1 -q` | `tests/test_api.py`, `tests/test_program.py`, `tests/test_renderer.py` |
| 2 | Built-in starter assets (40 styles, 40 characters, 20 effects, 20 animations, sounds, palettes) | `python -m pytest tests/ -m phase2 -q` | `tests/test_phase2_assets.py` |
| 3 | LLM API providers, models, per-stage defaults | `python -m pytest tests/ -m phase3 -q` | `tests/test_ai.py` |
| 4 | Generation CLI + standalone preview | `python -m pytest tests/ -m phase4 -q` | `tests/test_cli.py` |
| 5 | External coding-agent CLI tools (claude/codex/opencode/gemini/agy/custom) | `python -m pytest tests/ -m phase5 -q` | `tests/test_tools.py` |

Single-file equivalents (same thing, no markers needed):

```bash
python -m pytest tests/test_api.py tests/test_program.py tests/test_renderer.py -q   # phase 1
python -m pytest tests/test_phase2_assets.py -q                                     # phase 2
python -m pytest tests/test_ai.py -q                                                 # phase 3
python -m pytest tests/test_cli.py -q                                                 # phase 4
python -m pytest tests/test_tools.py -q                                               # phase 5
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

## Frontend checks

```bash
cd web
pnpm check    # tsc --noEmit (types)
pnpm build    # tsc --noEmit && vite build (main + preview bundles)
```

## Browser smoke test (optional, needs a built frontend + running API)

`web/smoke.mjs` drives a real Chrome against the running app at
`http://127.0.0.1:8877`: opens the demo project, walks panels, generates an
AI prompt, edits code, previews a patch, exports. Run it with the app up:

```bash
# terminal 1: API + built frontend
cd api && python main.py            # or: uvicorn api.main:app --port 8877
# terminal 2:
cd web && node smoke.mjs
```

It needs Google Chrome installed (playwright-core uses the system Chrome).

## Writing new tests

- Give the file a phase mapping in `tests/conftest.py` (or use
  `@pytest.mark.phaseN` directly — markers are registered there).
- Keep per-phase files separate so the user can run exactly one phase.
- Mock external processes/providers (see `_patch_run` in
  `tests/test_tools.py`); tests must not need claude/codex/opencode, network,
  or API keys.
- Renderer-dependent tests: probe for skia like `tests/test_api.py` does and
  `skipIf` with an actionable message.
