# MotionStudio — Feature Inventory

**Status:** New reference document (December 2026). Complete inventory of what the app has, how each feature works, and where it lives in the code. Verified against the source at commit `a8aa4fa`.

Legend: **[S]** shipped and verified · **[P]** partially shipped / caveats noted · **[N]** not implemented (see `IMPROVEMENTS.md`)

---

## 1. Project management

| Feature | State | Notes / location |
| --- | --- | --- |
| Create, open, duplicate (blank or full), archive, tag, search projects | **[S]** | Project library dialog; `api/main.py`, `web/src/Dialogs.tsx` |
| Rename, format changes (resolution, fps) in settings | **[S]** | Settings dialog; even-dimension and fps limits validated |
| Autosave with visible state and failure retry | **[S]** | 430 ms debounced `PUT /api/projects/{id}`; serialized save chain in `main.tsx` |
| Undo/redo (session) with drag batching | **[S]** | 100-step stack, 750 ms batch window; text fields excluded |
| Named version snapshots + restore | **[S]** | `revisions` table; Version history dialog; CLI patch auto-snapshots |
| Portable ZIP bundles (export/import with name remapping, new IDs) | **[S]** | `/api/projects/{id}/bundle`, `POST /api/bundle`; 1 GiB / 2048 files |
| Legacy import of MotionVideoStudio briefs + legacy render playback | **[S]** | `/api/legacy`, `/api/legacy-jobs` |
| First-run seed project ("Into the Wild", 30 s, 5 scenes, music) | **[S]** | `api/example.json` seeded when store is empty |
| Automatic migrations between schema versions | **[N]** | Schema pinned to `version: 1`; no migration framework yet |

## 2. Visual editing

| Feature | State | Notes |
| --- | --- | --- |
| Stage with zoom-to-fit aspect frame, selection, drag-to-move | **[S]** | `Preview.tsx`; pointer-capture dragging in percent coordinates |
| Safe-area guides, fullscreen stage playback | **[S]** | Stage toolbar |
| Layer types: text, image, video, circle, box, character | **[S]** | `model.ts`; shapes are solid fills |
| Layer properties: position, size, rotation, opacity, color, font, hidden | **[S]** | Inspector + Layers list; raise/lower ordering |
| Video layers with timeline-synced playback | **[S]** | `Film` component syncs `currentTime` to scrub position |
| Motion presets: Rise, Fade, Zoom, Drift, Bounce, Spin, Keyframes | **[S]** | Deterministic formulas + easing (linear, ease-out, ease-in-out), intensity 0–2, loop, delay |
| Keyframe editor (time, x, y, scale, rotation, opacity) | **[S]** | Motion panel; strictly increasing times validated |
| Effects: Shadow, Glow, Blur, Grayscale | **[S]** | CSS filters in preview; Skia equivalents in export |
| Scene camera: Still, Push in, Pull out, Pan left, Pan right | **[S]** | Linear zoom 1→1.12, pan ±5 % width; cover backgrounds only |
| Scene transitions: Cut, Fade, Wipe | **[S]** | Fade from black / wipe reveal over `min(0.5, duration/2)` |
| Art styles (background, palette, font) with apply-to-scene | **[S]** | Styles panel; style can also carry code (code-owned background program) |
| Scene templates (save / place / delete) | **[S]** | `templates` array on project |
| Character library with linked placement (`origin`) and propagate-on-edit | **[S]** | Characters panel; Motion Lab updates placed copies |
| Multi-select, align/distribute, snapping on canvas, crop/fit controls | **[N]** | Single-selection only today |

## 3. Timeline

| Feature | State | Notes |
| --- | --- | --- |
| Ruler scrubbing, playhead, time display | **[S]** | `Timeline.tsx` |
| Scene blocks with trim (edge drag), reorder, duplicate, delete | **[S]** | Split copies scene-local animation and restarts timing |
| Split at playhead | **[S]** | Attached audio cues keep original absolute start |
| Snap to scene edges and markers | **[S]** | Magnet toggle |
| Markers (set, jump) | **[S]** | `markers: number[]` on project |
| Zoom 1–6× and fit | **[S]** | |
| Audio rows with waveforms, seek, mute, solo | **[S]** | `Wave` component; solo limits to one cue in preview |
| Layer-level tracks (per-layer clips/keyframes on the timeline) | **[N]** | Layers are per-scene only; no layer track rows |
| Ripple edit, ripple delete, crossfade handles | **[N]** | |

## 4. Code authoring (Motion Studio engine)

| Feature | State | Notes |
| --- | --- | --- |
| `draw(canvas, t, progress, scene, api)` frame programs | **[S]** | Attach to project, scene, style, layer |
| `animate(t, progress, scene)` transform programs (code motion presets) | **[S]** | Returns x/y/rotation/scale/opacity dict |
| `score(cue, api)` note-event programs → WAV synthesis | **[S]** | ≤180 s, ≤1,500 notes, 24 kHz stereo, peak-normalized |
| Drawing API: clear, rect, box, paper, circle, line, polygon, text, transforms, save/restore | **[S]** | `api/draw.py` op interpreter; 1280×720 canonical space |
| Sandbox: AST whitelist, `import math` only, builtin whitelist, subprocess isolation, 7 s batch timeout, 384 MB memory job, 1,500 ops/frame, 64 KB source, 12 MB output | **[S]** | `api/program.py`; errors reported with line numbers |
| Batched preview frames (`POST /api/frames`, 16 fps chunks, cached + prefetched) | **[S]** | `web/src/program.ts`; preview and renderer share the engine |
| Motion Lab: Python / JSON / Prompt tabs, starter templates, live player, validate & preview, structured diff on apply | **[S]** | `web/src/MotionLab.tsx`; per-kind templates built in |
| Character placement from code, layer propagation, "remove layers on apply" mode | **[S]** | Motion Lab build/apply logic |
| Image/video drawing inside code programs | **[N]** | Op set is primitives-only |
| Code ⇆ visual two-way sync | **[N]** | Code fields are code-owned by decision; JSON patch review is the bridge |
| Additional easing curves (custom bezier in presets UI) | **[N]** | Code `animate` can implement any curve; the preset UI has three |

## 5. AI Assist and data editing

| Feature | State | Notes |
| --- | --- | --- |
| Portable prompt builder (scope, instructions, context blocks) | **[S]** | Local only; nothing sent externally |
| Three output formats: Structured patch / Complete JSON / Media prompt | **[S]** | `web/src/Workspace.tsx` |
| Data editor: paste/import JSON, format, validate, field diff with per-change accept/reject | **[S]** | Before/after live previews; arrays replace wholesale; IDs protected |
| Scoped CLI patch (project/scene/layer) with dry-run diff and snapshot-on-apply | **[S]** | `api/cli.py patch` |
| Direct AI provider integration (local model or hosted) | **[N]** | Deliberate v1 decision; scaffolding exists |
| Generated media (image/video) import pipeline | **[N]** | Media prompt format prepares for it; import is manual today |

## 6. Audio, narration, captions

| Feature | State | Notes |
| --- | --- | --- |
| Audio cues: upload, kind (music/voice/sound), project/scene attach, start/trim/duration/volume/fade/loop/mute | **[S]** | Audio panel + timeline rows |
| Procedural music via code scores with instant preview | **[S]** | `POST /api/score` returns WAV; Motion Lab player |
| Windows narration (System.Speech) synthesized during export | **[S]** | `api/speak.ps1`, per-scene voice lines; voice list from `/api/health` |
| Captions: live overlay, burned-in export, SRT sidecar | **[S]** | Renderer writes `captions.srt` when enabled and populated |
| Audio prompt composition fields (`cue.prompt`) feeding AI Assist | **[S]** | Prompt dict on cues |
| Cross-platform TTS engines | **[N]** | Windows-only path |
| Audio ducking / auto-mix against narration | **[N]** | |

## 7. Rendering and export

| Feature | State | Notes |
| --- | --- | --- |
| FFmpeg export H.264 + AAC MP4 with encoder fallback (QSV → NVENC → x264) | **[S]** | `api/renderer.py` |
| Scene-only or whole-video renders | **[S]** | Export dialog + `POST /api/jobs` |
| Progress, ETA, cancel, retry, per-job log | **[S]** | Job records in SQLite; Render library UI; CLI status/cancel |
| Cover image (`cover.png`), project snapshot per job | **[S]** | Written into the job folder |
| Watch + download any job file; compare render inputs | **[S]** | Render library dialog |
| Interrupted-render recovery marking | **[S]** | Restart marks queued/running jobs failed |
| Bitrate/quality controls, output presets (GIF, WebM, ProRes, alpha) | **[N]** | Hardcoded encoder quality flags |
| Parallel render workers / batch queue depth | **[N]** | Single worker thread today |
| Cross-platform FFmpeg configuration | **[N]** | Hardcoded Windows path |

## 8. Automation, API, developer experience

| Feature | State | Notes |
| --- | --- | --- |
| HTTP API: 19 routes (projects, versions, assets, jobs, validate, prompt, schema, frames, score, bundle, legacy, health, example-code) | **[S]** | `API.md`; OpenAPI docs at `/docs` |
| CLI with 18 commands incl. render/preview wait-and-download | **[S]** | `api/cli.py` |
| JSON Schema endpoint + strict Pydantic validation | **[S]** | `GET /api/schema` |
| Full-video code example served at `/api/example-code` | **[S]** | `examples/ams.json` (8 scenes, 5 styles, 11 presets) |
| Unit tests + browser smoke test + demo regeneration script | **[S]** | `tests/`, `web/smoke.mjs`, `create_demo.py` |
| CI (GitHub Actions), linting, type-check gates | **[N]** | Manual runs only |
| `docs/` architecture folder / ADRs | **[N]** | Root-level docs instead |

## 9. What "we were trying to do" — mapping the original plan to outcomes

The original PRODUCT-SPEC (planning draft) declared seven headline ambitions. Outcome:

1. **Visual + code as peers** → Delivered: every panel row has AI Assist / Edit JSON; Motion Lab covers all eight entity kinds in code.
2. **Full-video code generation (ams.py acceptance case)** → Delivered: `examples/ams.py`/`ams.json` load, preview, and export; `/api/example-code` serves it.
3. **Persistent preview everywhere** → Delivered: stage, timeline, Motion Lab, AI Assist before/after.
4. **Reliable local FFmpeg export** → Delivered with hardware encoder fallback and job lifecycle; quality controls still missing.
5. **Versioned, validated, portable projects** → Delivered: schema validation, snapshots, bundles, legacy import.
6. **Copyable prompts/JSON/code formats** → Delivered: Prompt tabs, Copy actions, CLI prompt/patch.
7. **Untrusted user code safety** → Delivered via AST whitelist + subprocess isolation; "no executable user code in the API process" is enforced in `CONTRACT.md` terms.

Where the plan changed: bidirectional visual/code sync was consciously dropped (code-owned fields + patch review instead); the full Python drawing API was narrowed to a sandboxed op subset; `docs/` folder was replaced by root docs; AI provider integration and score generation via prompts were deferred — score shipping as code instead of "prompt composition".
