MotionStudio — Product and Build Specification
Status: Updated product specification. This revision describes the app as it is actually built (repo state: commit a8aa4fa, December 2026) and replaces the earlier planning draft. The planning draft treated most features as unverified prototype work; this revision records what is implemented, how it works, what was decided, and what remains open.

Product: MotionStudio — a local-first, Windows-oriented motion graphics video editor with a web-based editing UI, a local Python API, a sandboxed code authoring engine, and an FFmpeg export pipeline.

Companion documents:

README.md — setup, start commands, troubleshooting, shortcuts
API.md — HTTP API, CLI commands, agent workflows
CONTRACT.md — the terse integration contract (model, math, endpoints)
UI-SPEC.md — new: workspace layout, panels, dialogs, interaction details
FEATURES.md — new: complete feature inventory with implementation notes
IMPROVEMENTS.md — new: suggested new features and improvements, prioritized
1. Product goal
Build a desktop-oriented web app for creating complete animated videos from editable scenes, reusable assets, and motion graphics. Users create content visually, write sandboxed Python code for it, or combine both approaches. Image, video, audio, and other media imports are supported; code-driven graphics are a first-class way to create or edit any suitable part of a video.

Users can return to preview at any time while editing, inspect scene and full-video playback, and render an export locally through a reliable FFmpeg-based pipeline. The app makes projects understandable, recoverable, and portable.

This goal is now substantially met in the current build. The remaining distance to "done" is tracked in section 19 and in IMPROVEMENTS.md.

2. Product principles
These are unchanged and are now enforced by the implementation:

Local-first projects, assets, rendering, and saved data. The API binds to loopback only; no cloud services are required or called.
Visual editing and code editing are peers. Every editor panel has an "AI Assist / edit data" path and the Motion Lab opens code authoring for any entity kind.
The same project model drives both preview and export. Preview approximates browser rendering; the renderer computes the identical layout math in Skia, and code-driven frames come from the same api/program.py engine in both paths.
Preview is available throughout the workflow: from the stage, the timeline, the Motion Lab, and the AI Assist before/after comparison.
Work is preserved with debounced autosave to SQLite, a visible save state, in-session undo/redo, named durable revisions, and recoverable render job records.
Portable prompts, project JSON, and Python code are copyable for every supported entity (Prompt tab in Motion Lab, Prompt mode in AI Assist, Copy project / Copy scope in the Data editor).
Errors are actionable: validation messages name the offending field; Python errors report the failing line number; the renderer writes a per-job render.log.
Common video formats and aspect ratios are supported while rendering controls stay simple (resolution, frame rate, caption burn-in).
3. Current release status
The app is a working vertical slice, not a prototype. Implemented and verified in code:

Area	Status
FastAPI local service on 127.0.0.1:8877 serving the built frontend	Implemented
SQLite-backed projects, assets, jobs, revisions (data/motionstudio.sqlite3)	Implemented
Strict project validation (Pydantic, extra=forbid) + JSON Schema at /api/schema	Implemented
Versioned project schema (version: 1) with reference integrity checks	Implemented
Local asset upload (512 MiB cap), registration, metadata, missing-file detection	Implemented
Visual editor: stage, timeline, inspector, seven panels, command palette, tour	Implemented
Motion presets (Rise, Fade, Zoom, Drift, Bounce, Spin, Keyframes) and effects (Shadow, Glow, Blur, Grayscale)	Implemented
Sandbox code engine: draw / animate / score programs on project, scene, style, layer, preset, and cue	Implemented
Motion Lab: Python/JSON/Prompt editor with live preview for all code kinds	Implemented
AI Assist: portable prompt builder + structured patch review with per-change accept/reject	Implemented (local only; no provider calls)
Procedural music scores rendered to 24 kHz WAV (≤180 s, ≤1,500 notes)	Implemented
Windows narration (System.Speech) synthesized during export	Implemented
Captions: per-scene text, burned-in during export, SRT sidecar	Implemented
FFmpeg export: Skia frame compositing, hardware encoder fallback (Quick Sync → NVENC → x264), AAC audio	Implemented
Render jobs: queue, progress, ETA, cancel, retry, per-job render.log, cover.png, project.json	Implemented
Portable ZIP bundles with asset remapping on import	Implemented
Legacy import from motionVideo/MotionVideoStudio briefs and legacy render playback	Implemented
CLI (python -m api.cli) with 18 commands including scoped patch with dry-run diff	Implemented
Named version snapshots with restore	Implemented
First-run seed project ("Into the Wild", 30 s, five scenes)	Implemented
Unit tests (tests/), browser smoke test (web/smoke.mjs)	Implemented
Explicitly not in this release (stated plainly): direct AI provider calls, skeletal character rigs, advanced masks, multilingual text tracks, collaboration, automatic batch variants, arbitrary Python (only a sandboxed drawing subset), imported fonts, gradients/strokes on visual shapes, cross-platform runtime (hardcoded Windows paths), image/video drawing inside user code.

4. System architecture
text
MotionStudio/
  README.md, PRODUCT-SPEC.md, API.md, CONTRACT.md
  api/            FastAPI app, store, renderer, code engine, CLI
    main.py       HTTP API, Pydantic models, job queue, bundles, legacy
    renderer.py   Skia frame compositing, FFmpeg assembly, narration, captions
    program.py    AST-whitelisted Python subset evaluator (subprocess-isolated)
    draw.py       Safe Skia drawing-op interpreter (1280x720 canonical space)
    score.py      Procedural note scores → WAV
    cli.py        HTTPX-based CLI client
    schema.json / example.json
  web/            React 19 + TypeScript + Vite frontend (single-page editor)
    src/          model.ts (types), main.tsx (shell), Panels, Inspector,
                  Timeline, Preview, Draw, MotionLab, Workspace, Dialogs
  examples/       ams.py + ams.json — full code-generated video example
  data/           runtime data (not committed): sqlite, media/, renders/
  tests/          unittest suite
One process serves API and frontend on port 8877; Vite dev mode proxies to it.
Storage: SQLite for projects/assets/jobs/revisions; filesystem for uploaded media and render outputs. Back up by copying data\ with the app stopped.
Security posture: TrustedHost + CORS restricted to loopback origins, CSP sandbox on /media, strict filename/path validation, 512 MiB upload and 1 GiB bundle caps, GZip middleware.
User code never runs in the API process: it is AST-checked, then executed in a -I -S subprocess with a 7-second timeout, a 384 MB Windows Job Object memory limit, a 1,500-operations-per-frame cap, 64 KB program size cap, and a 12 MB command-output cap. Only import math is allowed; the builtin set is a fixed whitelist.
5. Core workflow
Launch via start.bat (or python -m api.cli serve); the last-open project restores automatically.
Create a project in the Project Library (blank, duplicate, or from the seeded example) and set name, tags, format, resolution, and frame rate in Settings.
Build scenes in the Scenes panel: add, reorder by drag, duplicate, save as template; set duration, background, art style, camera, and transition in the inspector.
Compose each scene from Text, Media, Styles, Characters, and Motion panels; drag layers directly on the stage and fine-tune in the Layers list.
Animate with motion/effect presets, keyframed presets, or write code in the Motion Lab (draw, animate, or score programs).
Arrange timing on the timeline: scrub, split, trim, snap, set markers, attach audio cues; play with Space.
Edit data directly when wanted: AI Assist to build a portable prompt, or the Data editor to paste JSON, validate, review a field diff, and apply.
Validate (automatic on save; explicit warnings from /api/validate), then Export: choose whole video or one scene, resolution, frame rate, caption burn-in.
Monitor in the Render library: progress, ETA, cancel, retry, watch, download, compare render inputs; outputs land in data/renders/<job>/.
Snapshot versions deliberately in Version history; autosave handles everything else.
6. Editing workspace
Full layout and interaction detail lives in UI-SPEC.md. Summary:

Topbar: brand / project library, project name, save state (Saved / Saving / Unsaved + retry), undo/redo, command search (Ctrl+K), version history, renders button with live progress, AI Assist, Export.
Left rail: Scenes, Media, Text, Styles, Characters, Motion, Audio panels, plus Code (opens Motion Lab), Settings, Help (replays the 4-step tour). Panels open as drawers; below 761 px a mobile bar swaps between panel and inspector.
Stage: aspect-correct preview with backdrop (color or cover image), camera moves, transitions, live captions, safe-area toggle, fullscreen, previous/next scene, play/pause, loop, mute; direct manipulation — click to select, drag to move a layer.
Timeline: ruler scrubbing, scene blocks with transition chips, split at playhead, duplicate, delete, snap toggle, markers, zoom 1–6× and fit, audio track rows with waveforms, solo and mute per cue.
Inspector: scene name/duration/style/background/camera/transition/prompt and the layer list (add, hide, raise, lower, duplicate, edit JSON, delete) with full layer properties.
Dialogs: project library, settings, version history, export, render library, command palette, confirmations, toasts.
7. Visual authoring
Implemented controls and their project properties:

Project: width/height (even, ≤7680×4320), fps (≤120), name, tags, archived, appearance theme.
Scene: duration (≤3600 s), background #rrggbb or /art/… cover image, style reference, camera (Still, Push in, Pull out, Pan left, Pan right — linear zoom 1→1.12, pan ±5 %), transition (Cut, Fade, Wipe — fade in from black / wipe reveal over min(0.5, duration/2)), narration line, caption text, prompt.
Layer: type (text, image, video, circle, box, character), name, text, source, x/y as canvas-percent center coordinates, size (text = % of canvas height, image/shape = % of width, aspect preserved), rotation, opacity (0–1), color #rrggbb, font (Georgia, Arial, Impact), motion/effect preset references, hidden flag.
Presets: motion actions Rise, Fade, Zoom, Drift, Bounce, Spin, Keyframes; effects Shadow, Glow, Blur, Grayscale; duration, delay, easing (linear, ease-out, ease-in-out), intensity 0–2, loop toggle, keyframe list (time 0–1, x, y, scale, rotation, opacity) with strictly increasing times. The Motion panel provides full keyframe editing.
Audio cues: kind (music, voice, sound), source or code score, project-wide or scene-attached, start, trim, duration, volume 0–2, fade, loop, mute, solo.
Styles: background, palette colors, font, description, guidance, source; applying a style sets scene background and font.
Characters: standalone reusable layers; placing inserts a copy linked by origin, so Motion Lab edits propagate to placed copies.
Constraints enforced by validation: ≥1 scene, ≤250 scenes, ≤1 hour total, ≤100 layers per scene, unique IDs across all groups ([A-Za-z0-9_-]{1,64}), referenced styles/presets/scene-audio must exist.

8. Code-driven motion graphics
Code authoring is implemented as a sandboxed, drawing-only Python subset. It is a deliberate departure from the planning draft's "full Python API" idea: no arbitrary Skia access, no I/O, no third-party imports. This is what shipped:

8.1 Where code attaches
Every major entity carries an optional code string: whole project, scene, style, layer, motion preset, effect preset, and audio cue. The renderer resolves them in a fixed order (style → project → scene as background "base" program; per-layer programs; per-layer motion/effect programs) and merges the results.

8.2 Entry points
Draw programs — def draw(canvas, t, progress, scene, api): ... — paint a frame in a 1280×720 canonical space. api supports: clear(color), rect, box(x,y,w,h,color,radius), paper(x,y,w,h,color,angle) (a styled rotated card with shadow), circle, line(x1,y1,x2,y2,color,width), polygon(points,color), text(s,x,y,size,color,bold,align), save/restore/translate/rotate/scale, and note(...) for audio programs. t is scene-local seconds, progress normalized 0–1, scene includes name, duration, index, total, style, voice, caption, prompt.
Animate programs — def animate(t, progress, scene): ... returning a dict with any of x, y (percentage points), rotation (degrees), scale and opacity (multipliers). These power code-owned motion presets; the preview applies them exactly like built-in presets.
Score programs — def score(cue, api): ... emitting api.note(start, duration, hz, volume) events (20–8000 Hz, volume 0–1), synthesized offline into stereo WAV.
8.3 Sandbox and limits
AST whitelist of node types (no classes, try, while, lambdas, imports beyond math, private names, attribute stores); builtin whitelist (abs min max round range enumerate len int float str zip sum bool); defined helpers allowed. Execution: subprocess -I -S, 7 s per batch, 384 MB memory job limit, ≤1,500 draw ops/frame, ≤1,500 notes, ≤64 KB source, ≤12 MB encoded output, bounded to 3 concurrent batches. Errors surface as Line N: ….

8.4 Preview parity
The frontend fetches code frames from POST /api/frames (per-scene, 16 fps sampling in 3-second chunks, cached and prefetched) and renders the returned op lists on a canvas (Draw.tsx); the renderer executes the same programs through the same api/program.py and paints the same op lists in Skia. Both paths therefore agree on code-owned visuals; static layers remain browser-rendered in preview and Skia-rendered in export, which is the documented source of minor text-metric differences.

8.5 Visual/code synchronization
Not bidirectional, by decision. Code fields are code-owned: visual controls never rewrite them. The Motion Lab shows the JSON form alongside Python, supports pasting either, validates before applying, previews live, and shows a structured diff ("Review changes") before saving. The AI Assist Data editor applies JSON patches field-by-field with per-change accept/reject — this is the sanctioned route for small visual edits to code-bearing projects.

8.6 Copyable generation formats
Implemented for every entity kind: the Motion Lab Prompt tab builds a complete generation prompt (entry-point contract, API surface, timing context, existing source to revise); AI Assist builds scoped prompts for structured patch / complete JSON / media-generation formats with selectable context blocks; the Data editor copies project, scope, or selection JSON; every template is loadable as a starter (Load starter).

8.7 Full-video example
examples/ams.py + examples/ams.json — an 8-scene, 60-second, fully code-generated video ("Audit Management System", 5 styles, 11 presets, 1 character) is served at GET /api/example-code and is the acceptance case for whole-video code authoring. The seeded first-run project ("Into the Wild") demonstrates the media/visual path.

9. Media and assets
Upload via file picker (PNG, JPEG, WebP, MP4, MOV, WebM, WAV, MP3, OGG, M4A), 512 MiB each, deduplicated by name with collision suffixes.
Asset registry records name, kind, source, license, prompt, created date; missing files are flagged (missing) and reported by /api/validate warnings; Media panel relinks existing assets project-wide (replaceSource).
Sources are project-relative: /art/… (shipped artwork) or /media/… (uploads). Scene/style backgrounds may be colors instead.
One asset reused across scenes is the normal case; characters/objects are created from primitives, imported media, or code.
10. Preview and playback
Preview is always reachable: the stage, timeline scrubbing, Motion Lab players, AI Assist before/after.
Supports play/pause (Space), loop, mute, rAF-driven playback clock, frame stepping (arrows; Shift = one second), scene jumps, ruler scrubbing, time display, fullscreen.
Scripted scenes fetch batched frames; status ("Preparing preview…", errors) is shown inline without losing the last valid frame.
Video layers sync their currentTime to the timeline; audio cues sync with volume, fades, trim, loop; solo mutes other cues in preview.
Interactive preview vs. final export differ only in text/video decoding paths, as documented in the README troubleshooting section.
11. Project data and persistence
Single strict schema (version: 1) for settings, scenes, layers, styles, presets, characters, templates, audio, speech, captions, markers; JSON Schema served at /api/schema; TypeScript source of truth in web/src/model.ts.
Autosave: every edit marks the project dirty; a 430 ms debounce PUTs to PUT /api/projects/{id} through a serialized save chain; save state is always visible; beforeunload warns on unsaved changes; save failures show an inline retry banner.
Undo/redo: in-session, 100 steps, batched per control (750 ms window) so slider drags collapse into one undo step; text fields excluded.
Named revision snapshots (POST /api/projects/{id}/versions) persist full project copies; restore and compare from the Version history dialog. CLI patch --apply auto-snapshots before replacing a project.
Duplicate, rename, archive, tag, and search in the Project Library; blank duplicates inherit current libraries and format.
Bundles: export ZIP (project + referenced assets + metadata) and import with conflicting-name remapping and new IDs; excludes render and snapshot history; 1 GiB / 2048-file caps.
Interrupted renders are marked failed on restart rather than silently resumed; data/ is the single backup unit.
12. Rendering and export
Pipeline: api/renderer.py composites each frame in Skia (layers, presets, camera, transitions, code op lists; OpenCV decodes video layers), mixes audio (uploaded cues + procedural scores + synthesized narration), then FFmpeg assembles H.264 + AAC MP4.
Encoder selection tries Intel Quick Sync (h264_qsv), then NVIDIA NVENC (h264_nvenc), then CPU libx264.
FFmpeg path is currently hardcoded (E:\programs\ffmpeg\...\ffmpeg.exe) — see section 19.
Outputs per job: final.mp4, cover.png, render.log, project.json, optional captions.srt and narration audio. Job states queued/running/done/failed/cancelled with progress, ETA, cancellation (checked between frames), and retry.
Scene-only renders supported; the Render library can watch and download any produced file and compare render inputs between jobs.
Validation of output dimensions/duration/streams is implicit in the render report; warnings identify missing referenced paths.
13. Audio, narration, captions, and score
Timeline audio: uploaded cues and code scores, project-wide or scene-attached; scene cues start relative to their scene and may overlap the next; trim, volume, fade, loop, mute, solo; waveforms shown per cue.
Narration: per-scene voice lines synthesized with Windows System.Speech during export (api/speak.ps1); voice list from /api/health; the Audio panel edits script, voice, and "Use Windows speech".
Captions: per-scene caption text shown live on the stage; export burns them in and writes an SRT when enabled.
Music: procedural score programs rendered to WAV (≤180 s, ≤1,500 notes, soft-attack pluck synthesis, peak-normalized); the Motion Lab audio player previews them without export.
14. AI Assist and prompt workflows
Local-only by design: POST /api/prompt assembles a portable prompt (scope, instructions, selected context blocks); nothing is sent externally; the user pastes it into any tool of their choice.
Context blocks are opt-in: Selection, Format, Style, Timing, Scene, Audio, Full project — with an explicit privacy note.
Three output formats: Structured patch (JSON of changed fields only), Complete JSON (whole scope), Media prompt (standalone prompt for an external media generator).
The Data tab parses the response, merges it over the current scope, computes a field diff, validates the full patched project, shows before/after previews, and lets the user exclude any change before applying. Arrays replace wholesale; IDs are protected; layer-scoped edits are supported.
Motion Lab prompt tab covers code generation for all entity kinds with the same copy-review-apply loop.
15. Validation, errors, accessibility, security
Every save and every job submission passes full Pydantic validation; /api/validate additionally reports missing media, empty narration, silent prompt-cues, odd dimensions.
Code errors are separate from schema errors and renderer errors; each carries its own context (line numbers for code, field paths for schema, render.log for renderer).
Accessibility: aria-labels on icon buttons, role="alert" error regions, tooltips, keyboard-first shortcuts, status not conveyed by color alone (icons + text), focusable dialogs; a dedicated audit is still open (see IMPROVEMENTS.md).
Security: loopback binding, trusted-host enforcement, CSP sandbox for media, strict source-path and filename validation, upload/bundle size caps, subprocess isolation of user code, no executable user code in the API process.
16. CLI and automation
python -m api.cli (HTTPX against the running app — never touches SQLite directly): serve, health, list, get, create, update, schema, validate, assets list/upload, prompt, patch (scoped dry-run diff, --apply snapshots first), render (--scene, --wait, --output), preview (single scene, waits and downloads), status, cancel, export, import-bundle, legacy. These commands make the app scriptable and agent-friendly; documented agent workflows live in API.md.

17. Documentation
Shipped: root README.md (setup, first video, shortcuts, recovery, scope), API.md (CLI + routes + agent workflows), CONTRACT.md (terse integration contract), api/schema.json, api/example.json. The planning draft's docs/ folder was never created; UI-SPEC.md, FEATURES.md, and IMPROVEMENTS.md in this set now fill the architecture/UI gap at root level.

18. Decisions settled since the planning draft
Open question (old §17)	Decision
Python as the only user language; which backend?	Yes, Python only; a sandboxed op-list subset evaluated to Skia ops — not raw Skia access
Bidirectional code/visual sync?	No. Code fields are code-owned; structured JSON patch review is the sync boundary
v1 import formats	Images PNG/JPEG/WebP, video MP4/MOV/WebM, audio WAV/MP3/OGG/M4A; export MP4 H.264 + AAC only
AI provider integration?	None. Static portable prompt scaffolds only
Score/music in v1?	Yes, as procedural code scores with hard limits; no external music generation
Default project location/packaging	App-local data\ SQLite + folders; ZIP bundles for portability
Export presets and limits	Resolution + fps chosen at export; ≤7680×4320, ≤120 fps, ≤250 scenes, ≤1 h, ≤100 layers/scene
19. Known limitations and gaps
Recorded honestly, in priority order (details and proposals in IMPROVEMENTS.md):

Windows-only runtime — FFmpeg path, font paths, PowerShell narration are hardcoded absolute Windows paths; no macOS/Linux build.
No gradients, strokes, or masks in visual shape authoring; shapes are solid fills only.
Code cannot draw images or video — api exposes primitives only; media compositing inside code programs is unsupported.
Single render worker, single job at a time; no distributed or background batch rendering; no output presets (bitrate/quality controls are not exposed).
Undo history is session-only; durable history exists only via explicit snapshots.
Three fixed fonts; no font import or embedding; non-Latin text is untested in export.
Accessibility and i18n — English-only UI, no full keyboard map documentation, no screen-reader audit.
Text rendering parity — browser vs. Skia metrics can differ; only detectable by scene-level test exports.
No test CI — tests exist but are run manually; no GitHub Actions.
Templates ship as seeded scenes only — no template gallery beyond user-saved scene templates and the legacy converter.
20. Acceptance status (definition of done)
Create/save/close/reopen with scenes and assets intact — met (autosave + SQLite + beforeunload guard).
Create content visually, by code, or both — met (panels + Motion Lab; both attach to the same scenes).
Whole-video code example loadable, previewable, scene-editable, exportable — met (examples/ams.*, served via /api/example-code).
Imported image/video/audio assets alongside generated graphics — met.
Preview from the workspace at any time, following the playhead — met.
Copyable prompt/JSON/code formats for supported parts — met.
Timeline edits reflected in preview and export — met (shared math; browser/Skia text metrics caveat documented).
Local FFmpeg export with progress, errors, verifiable output — met.
Validation, autosave, undo/recovery, versioned data usable and documented — met (in-session undo; durable history via snapshots).
UI follows the design reference; README start instructions work — met for the implemented workspace; the original motionVideo/design.md reference is superseded by UI-SPEC.md.
Automated checks cover schema, code validation/preview, timing, render orchestration, representative export — partially met; suite exists, CI does not.