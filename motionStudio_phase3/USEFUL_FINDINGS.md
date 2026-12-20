# USEFUL_FINDINGS.md — Phase 3 (and baseline checks)

Findings discovered while implementing Phase 3 of `docs/studio-prompt.md`. Priorities:
P0 blocks correctness/security, P1 should be fixed soon, P2 is tracked in section 16 of the spec.

## Confirmed issues (fixed in this phase)

1. **Keys could leak through validation errors — P0 (fixed)**
   - Location: `api/ai.py` provider CRUD and generation routes.
   - Evidence: without masking, returning stored provider records would echo the full API key.
   - Fix: `ai_store.mask_key()` is applied in every route response; the raw key never
     leaves the storage layer. Keys live in the local SQLite settings table (`data/`,
     excluded from bundles/zips/git). Tests assert the masked form.

2. **Generate endpoint needed a reusable pipeline, not route-local logic — P1 (fixed)**
   - Location: `api/ai.py` → `api/generation.py`.
   - Evidence: Phase 4 (CLI generate) and Phase 5 (external tools) must reuse the exact
     same stage resolution + prompt + result handling.
   - Fix: `api/generation.py` owns the stage registry, backend resolution (stage default →
     global default → explicit override), and code/JSON extraction; `api/ai.py` only
     exposes HTTP. Phase 5 backends register through `generation.register_backend()`.

3. **`modelPopup` click-outside handling — P2 (open)**
   - The compact model picker closes only via its toggle button; an outside-click handler
     would improve UX. No data-loss risk. Recommended: small `useEffect` with pointerdown.

## Potential risks (documented, not blocking)

- **Provider base URLs are stored as plain text.** A user can point a provider at any
  URL, and the app will send the configured key there. This is inherent to BYO-key
  products (opencode and friends do the same), but the settings UI should warn when the
  base URL is not localhost and not HTTPS (currently only mentioned in notes).
- **Long generations hold an HTTP connection for up to 300 s.** Fine locally; if the app
  ever grows a multi-user surface this needs a job queue (the render queue pattern exists).
- **Anthropic "compat" servers** vary in `/v1` prefix conventions; the adapter appends
  `/v1/messages` to the base URL, which matches the official API but not every proxy.
  Documented in the settings hint (custom endpoints should be OpenAI-compatible).

## Baseline verification notes

- `tests/test_api.py` (7 tests), `tests/test_program.py`, `tests/test_renderer.py` all
  green before changes; re-run after Phase 3 changes: 12 passed, 2 skipped (the two
  skipped cases are Windows-only speech tests, skipped on the CI platform).
- `web` typecheck (`tsc --noEmit`) 0 errors; `vite build` succeeds.
- An earlier "corrupted line" suspicion in `web/src/Workspace.tsx` was a terminal display
  artifact (ANSI `[m` sequence swallowed during output), not a real code issue — verified
  by byte-level comparison and successful build. No fix was needed.
