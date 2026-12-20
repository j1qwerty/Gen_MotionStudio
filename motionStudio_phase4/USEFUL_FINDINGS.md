# USEFUL_FINDINGS.md — Phase 4

Continuation of the Phase 3 report; same priority scheme (P0 blocks correctness, P1 soon, P2 tracked).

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
