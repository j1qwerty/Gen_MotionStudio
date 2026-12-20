# MotionStudio — Product and Build Specification

**Status:** Planning document. This is the source of truth for defining the app before further implementation.  
**Product:** MotionStudio, a local-first motion graphics video editor.  
**Reference:** Existing `motionVideo/MotionVideoStudio` project for the local FFmpeg workflow and the supplied Python motion graphics example (`examples/ams.py`).  
**Design reference:** `motionVideo/design.md` (read and follow when implementing the frontend).

## 1. Product goal

Build a desktop-oriented web app for creating complete animated videos from editable scenes, reusable assets, and motion graphics. Users can create content visually, write code for it, or combine both approaches. Image, video, audio, and other media imports remain supported; code-driven graphics must be a first-class way to create or edit any suitable part of a video.

Users must be able to return to preview at any time while editing, inspect scene and full-video playback, and render an export locally through a reliable FFmpeg-based pipeline. The app should make projects understandable, recoverable, and portable.

## 2. Product principles

- Local-first projects, assets, rendering, and saved data.
- Visual editing and code editing are peers. Neither is a hidden advanced-only path.
- The same composition should preview and export consistently.
- Preview is available throughout the workflow, including from the timeline and after edits.
- Preserve work with autosave, explicit save state, undo/redo, version history, and recoverable render jobs.
- Expose copyable prompts, JSON, and code examples for reusable objects and effects.
- Make errors actionable: show the relevant scene, field, or code location and explain how to resolve it.
- Support common video formats and aspect ratios while keeping rendering controls clear.

## 3. Intended project layout

Create the new app in `E:\GenAI\MotionStudio` with separate `web` and `api` folders, plus root-level documentation and project configuration. Keep frontend and backend responsibilities separate and document all run commands in the root README.

```text
MotionStudio/
  README.md
  PRODUCT-SPEC.md
  web/                 # React/TypeScript editor
  api/                 # local API, project model, render orchestration
  docs/                # architecture, formats, renderer, decisions
  examples/            # sample project(s) and motion code
  data/                # local runtime data; generated, not committed
```

Do not modify the existing `motionVideo/MotionVideoStudio` reference app as part of building this new product.

## 4. Current prototype status

A prototype exists in this workspace. Treat it as a starting point, not as proof that a feature is complete or production-ready. Inspect it before implementation and keep or replace parts based on this specification and `motionVideo/design.md`.

Existing/prototyped areas include a FastAPI local service, SQLite-backed project data, project validation and versioning, local asset upload, a serial render-job queue with cancellation, packaging, a React/TypeScript editing surface, a timeline, a stage/preview area, inspectors, asset and character panels, effects/motion controls, audio controls, and JSON-oriented project editing. There is also prototype work for a Python drawing API, a code editor/preview path, and score/music support. These integrations have not been established here as complete or consistent. Confirm them before relying on them.

The existing renderer and reference project are useful for understanding FFmpeg, media handling, and local export. Recheck current files and dependencies during implementation. Do not infer that every prototype feature below already works end to end.

## 5. Core workflow

1. Create a project or open a local project.
2. Choose dimensions, aspect ratio, frame rate, and background; set a title and optional description.
3. Build scenes by importing media, creating objects visually, writing code, or mixing these methods.
4. Arrange scenes, layers, clips, and audio on the timeline. Adjust timing and transitions.
5. Select an object, scene, effect, or clip and edit it in the inspector or code editor.
6. Preview the current selection, current scene, or full timeline whenever needed. Scrub and play from the timeline.
7. Validate the project and review errors and warnings before export.
8. Choose render settings, start a local render, monitor progress, cancel if needed, and open the resulting file.
9. Save, reopen, duplicate, package, or restore a previous project version.

## 6. Editing workspace

The main workspace should follow the supplied design reference and provide:

- A project header with title, save status, undo/redo, preview/play controls, and export action.
- A central stage with zoom, fit, safe-area guides, background, selection outlines, and direct manipulation where supported.
- A persistent preview/player area or mode that can be opened at any point. It must support play/pause, seek, time display, frame stepping where practical, and previewing the selected scene or entire timeline.
- A timeline with scene blocks, tracks, clips, playhead, duration, zoom/scroll, selection, and visible audio. Users can add, reorder, duplicate, trim, and remove scenes and clips.
- A contextual inspector for selected scene, object, media, text, effect, animation, or audio.
- A project/assets browser for scenes, reusable characters, media, and other project elements.
- Clear visual distinction between project data, code, imported files, and generated output.
- Responsive behavior for supported desktop window sizes, with usable minimum dimensions and no clipped essential controls.

Exact panel placement and styling must be drawn from `motionVideo/design.md`; do not invent a different visual language without documenting why the reference cannot be followed.

## 7. Visual authoring

Provide visual controls, where appropriate, for canvas dimensions, aspect ratio, frame rate, background and duration; position, scale, rotation, opacity, anchor, ordering and visibility; text content, font, size, weight, alignment, color and layout; shapes, fills, strokes and gradients; image/video placement, crop/fit and transforms; keyframes and interpolation; scene duration and transitions; effects and motion presets with editable parameters and timing; audio clips, volume, fades, trim and synchronization.

Controls should expose the same underlying project properties as code where feasible. Editing one representation must update the other without silently discarding changes. If a feature cannot be represented in both modes, make the limitation explicit in the UI and project format.

## 8. Code-driven motion graphics

Code authoring is required for an entire video, a scene, a character/object, an animation, or an effect. Users must be able to create a project entirely with code or combine code with imported media and visual editing.

### 8.1 Supported levels

- **Whole project:** define scenes, duration, assets, composition, and timing in code or project JSON.
- **Scene:** define or replace scene composition and time-based drawing.
- **Object/character:** define appearance, reusable parameters, and optional behavior.
- **Animation:** define property changes over time with easing or custom time functions.
- **Effect:** define a reusable visual transformation or overlay with adjustable parameters.

### 8.2 Python drawing contract

The supplied example uses Python for graphics. Support a documented Python API with a stable entry point similar to:

```python
def draw(canvas, t, progress, scene, api):
    ...
```

`canvas` is the drawing surface or supported drawing context; `t` is time in seconds; `progress` is normalized progress for the current scene or clip; `scene` contains validated scene data; and `api` exposes documented drawing helpers. Final names and types must be established in an API document before implementation is considered complete.

Provide primitives and helpers for common shapes, text, image placement, transforms, opacity, compositing, gradients, paths where supported, and deterministic time-based animation. Errors should include file/scene context and a useful line or location when available.

Treat user code as untrusted input. Rendering code must run locally with clear resource limits, timeouts, and controlled file access. Document dependencies and security boundaries.

### 8.3 Visual and code synchronization

- Users can switch between visual and code modes for supported content.
- Visual edits update the represented source or structured project data.
- Code edits refresh preview and report parse/runtime errors without losing the last valid preview.
- Provide a way to revert, compare, or recover the last valid version.
- Clearly identify code-owned properties that visual controls cannot safely rewrite.

### 8.4 Copyable generation formats

Add an accessible **Show format / Copy** action for applicable entities: project, scene, character/object, animation, effect, and prompt. Offer formats meaningful for that entity: a prompt/instructions template, validated project JSON/schema example, and Python code using the supported API.

Examples must be complete enough to copy and adapt, include required parameters, and match the installed app version. Include copy confirmation and a way to open the example in the relevant editor. Do not claim the app generates AI content unless a model integration is specified and implemented.

### 8.5 Supplied full-video example

Use the supplied `examples/ams.py` as a representative acceptance case. It contains an approximately eight-scene, code-generated video. The final app should be able to represent and preview a comparable full video, support editing individual scenes, animations, and effects, and export it with timing and audio intact. Preserve the source example and document any necessary API adaptation rather than silently simplifying the scenario.

## 9. Media and assets

Support local import of images, video, audio, fonts where licensing/handling permits, and other explicitly supported formats. Include file picker and drag-and-drop import; metadata, thumbnail/preview, duration or dimensions; reuse of one asset across scenes; missing-file detection and relinking; portable project-relative asset references; and characters/objects created from primitives, imported media, or code.

Importing media is one creation path, not the only path. A scene or object must also be creatable with code and/or native visual tools.

## 10. Preview and playback

Preview must be reachable throughout editing, not only in an add/create dialog. At minimum support immediate preview after edits and a stable last-valid result when code fails; scene and full-timeline preview; seeking/scrubbing with synchronized playhead; play/pause and current/total time; distinction between interactive preview and final export quality/settings; and clear errors/loading/render states.

The same scene timing, assets, effects, and audio choices should be used by preview and export. Document unavoidable differences.

## 11. Project data and persistence

Define a versioned, validated project schema for settings, scenes, tracks, clips, assets, object definitions, code, animation, effects, audio, and render settings. Include autosave with visible state and explicit save; safe open, duplicate, rename, and delete; schema version and migrations; project history/snapshots and restore; validation of references and durations; human-readable JSON import/export where useful; packaging of required local assets and manifest; and recovery from interrupted app or render sessions.

Document default project and cache locations. Do not store large generated artifacts in source control.

## 12. Rendering and export

Use MotionVideoStudio as a reference for local FFmpeg media processing. Design an explicit pipeline that converts the project timeline to frames/audio and assembles output with FFmpeg. Keep renderer responsibilities documented; the browser must not be the only source of final render output.

- Export common MP4/H.264 with AAC as the first-class default; document other supported codecs/containers.
- Configure output dimensions, frame rate, quality/bitrate, audio, and output path.
- Show queued/running/completed/failed/cancelled states and progress where measurable.
- Allow cancellation and report actionable failures, including FFmpeg availability/version problems.
- Preserve scene timing, transitions, transparency/compositing, and audio synchronization.
- Validate output existence, dimensions, duration, frame rate, and audio stream when feasible.
- Organize temporary files and clean them safely after a job.
- Provide a concise log and a way to open the output location.

The README must state FFmpeg requirements, install/check guidance for supported platforms, and exact web/API start commands. Do not claim cross-platform support until exercised on those platforms.

## 13. Audio and score

Support imported audio on timeline tracks and code/project references where appropriate. Provide trim, volume, fades, and synchronization controls. If score/music generation remains in scope, define its interface, dependencies, deterministic behavior, and licensing before calling it supported. Current prototype score work is unverified and must not be advertised as complete based on its presence alone.

## 14. Validation, errors, and accessibility

Validate project structure before preview/export and identify the affected item. Keep code errors separate from project validation and renderer errors. Provide readable keyboard focus, labels, documented shortcuts, and status indicators that do not rely on color alone. Avoid destructive edits without undo or recovery. Include useful empty states and examples for creating a first scene.

## 15. Documentation and developer experience

Root `README.md` must include prerequisites, install steps, environment/configuration, exact commands to start API and web app, URLs/ports, data locations, FFmpeg setup/checks, sample project instructions, and troubleshooting. Add architecture and project/code API documents under `docs/`. Keep commands accurate for Windows PowerShell and document other platforms only when supported.

## 16. Definition of done

1. A user can create, save, close, and reopen a project with scenes and assets intact.
2. A user can create content using visual controls, code, or both.
3. A whole-video code example comparable to `examples/ams.py` can be loaded, previewed, edited by scene, and exported.
4. A user can add and reuse imported image, video, and audio assets alongside generated graphics.
5. Preview is available from the workspace at any time and follows the timeline playhead for scene and full-video playback.
6. A user can inspect/copy valid prompt, JSON, or code formats for supported project parts.
7. Timeline edits, scene order, duration, transitions, and audio are reflected in preview and export.
8. Local FFmpeg export reports progress and errors and produces a verifiable output file.
9. Project validation, autosave, undo/recovery, and versioned data behavior are documented and usable.
10. The UI follows `motionVideo/design.md`, and the root README gives working start instructions.
11. Automated checks cover project schema, code validation/preview, timing, render orchestration, and representative export. Unsupported behavior is listed plainly.

## 17. Decisions to settle before implementation

Record sensible defaults here or in an architecture decision record before locking the implementation:

- Is Python the only user code language for v1, and which drawing backend/API will it use?
- Are code and visual edits bidirectionally synchronized for all properties, or are some properties code-owned?
- What import formats, codecs, and platform targets are supported in v1?
- Are prompt templates static copyable scaffolds, or is an AI provider integration required?
- Is score/music generation part of v1 or a later milestone?
- What project location and packaging behavior should be the default?
- What are the initial export presets and resource limits?

Until decided, preserve the broad requirement: code-generated motion graphics across a full project and individual parts, alongside imported media and visual editing, with persistent preview and local video export.
