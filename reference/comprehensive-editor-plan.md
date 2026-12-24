# MotionStudio: comprehensive editor and integration plan

## Direction

Keep MotionStudio as the default product and system of record. Add an **Open in HyperFrames** action that launches HyperFrames Studio in a separate window, while integrating compatible HyperFrames capabilities behind MotionStudio's own editor and settings. Keep the existing FastAPI app, project library, AI/tool configuration, character library, Kokoro workflow and current user-facing features. Add adapters and a versioned project interchange layer instead of replacing the working project database or silently changing the current project format.

Use a modular architecture with selectable backends. Users choose provider/tool, speech recognition model, speech generation voice, render engine and optional external editor in Settings. Each choice has a capability check, status, and fallback; provider secrets remain in the existing local secret storage and do not enter projects or exports.

## Product shape

| Surface | Recommendation | Purpose |
| --- | --- | --- |
| MotionStudio main window | Keep as default and grow into the unified editor | Existing projects/features, native settings, integrated timeline, assets, characters, audio and AI workflows |
| Planning & Scheduling workspace | Add a distinct top-level tab/page in MotionStudio | Plan projects, assemble reusable content, configure generation, inspect each AI step, and schedule future video runs |
| Left library rail | Replace the scene-first left rail with a searchable asset/content library | Browse/import media, reusable scenes, characters, motion clips, audio, captions, transitions, effects and templates; drag items onto the timeline |
| Skills section | Add a first-class Skills library in the app | Browse, enable/disable, inspect, version and run workflow skills for video creation, captioning, character animation, style, project checks and export |
| HyperFrames window | Launch its local Studio on demand in a separate browser/app window | Full upstream editor access, compatibility experiments and authoring of HyperFrames-native projects |
| Project bridge | Add explicit import/export and capability reporting | Move supported content between MotionStudio and HyperFrames without pretending every effect/animation has a lossless mapping |
| Settings | Backend/provider registry with per-task defaults | Select AI providers, external coding tools, transcription, TTS, render backend and optional integrations |
| Asset and template library | Shared MotionStudio-managed library with source/format/license metadata | Reuse caption styles, transitions, effect presets, character rigs, motions, audio and project templates |

### Main editor layout change

Make the primary left rail a **Library** with tabs or filters for `Assets`, `Scenes`, `Characters`, `Motion`, `Audio`, `Captions`, `Transitions`, `Effects` and `Templates`. The default view should be the asset/import library, with upload/import, search, type filters, thumbnails, metadata and recent/favorite items. Users drag library content onto a scene/timeline track. Keep scene navigation available as a compact project outline or timeline scene markers; it should not consume the main left library area. Define clear drag behavior: drop media creates a layer/cue at the playhead; drop a scene/template inserts a scene/sequence; drop a character inserts a character instance with no implicit animation; drop a motion clip applies it only after rig compatibility is shown. Existing `Library.tsx`, `Timeline.tsx`, and asset APIs can be evaluated as the starting points.

## Architecture proposal

```text
MotionStudio web (default editor)
  ├─ Project / scene / layer model (versioned; preserve current projects)
  ├─ Timeline, preview, inspectors, captions, audio, rig and 3D panels
  ├─ Settings: provider adapters + tool adapters + backend selection
  └─ HyperFrames launch / import-export bridge
       └─ HyperFrames Studio in separate window (native HyperFrames format)

FastAPI services
  ├─ Project, asset, revision, template and job APIs
  ├─ Generation orchestrator -> selected provider OR selected coding tool
  ├─ Audio: Kokoro TTS -> audio asset + aligned/edited caption cues
  ├─ ASR adapter: faster-whisper / SraVaani -> transcript + word spans
  ├─ Render adapter: current renderer / HyperFrames producer / Remotion renderer
  ├─ Character adapter: rig assets, animation clips, retarget and preview
  └─ Capability, health, logs and job progress APIs
```

## What to adopt from the upstream projects

| Capability | Best source / module | Proposed use | Boundary and work |
| --- | --- | --- | --- |
| Main timeline/editor | HyperFrames `@hyperframes/studio` | Study and selectively integrate timeline, player, source editor, property panels, guides, snapping and editor patterns into the main app | It expects HyperFrames state/composition contracts. Port components or build a MotionStudio adapter; do not assume drop-in compatibility |
| Separate complete editor | HyperFrames CLI `preview` + Studio | Add an Open HyperFrames button that opens a local project folder/session in a new browser window | Start/stop/status managed process, port discovery, project path, errors, and avoid exposing arbitrary local paths |
| Composition runtime | HyperFrames Core, or Remotion core as alternate | Prototype a composition adapter for scene timing and playback | Choose one canonical MotionStudio model; adapters translate to/from upstream formats. Avoid dual-authoritative timelines |
| Interactive preview | HyperFrames Player/Studio or Remotion Player | Use a frame-accurate preview surface with scrubbing and playback | Define timebase and asset URL mapping; test parity with final render |
| Rendering | HyperFrames Engine/Producer first candidate; Remotion Renderer optional | Add render backends behind job interface, using the locally installed FFmpeg where supported | HyperFrames requires Node 22.19+, FFmpeg and pinned Chrome; Remotion renderer has compositor binaries. Validate color, audio, fonts, alpha, cancellation and determinism before defaulting |
| Media/audio | HyperFrames producer/audio pipeline; Remotion media packages | Better media handling, audio mixing, trim/fade/loop and export controls | Keep Kokoro as TTS backend; map generated audio to project assets and cues |
| Caption style source | HyperFrames catalog/registry and Remotion captions | Inspiration and reusable primitives for caption layouts, word emphasis and animation | MotionStudio template schema should be stable and independent of either renderer |
| Transitions/effects | HyperFrames shader transitions/registry; Remotion transitions/effects | Expand transition and effect catalog | Store declarative settings and render adapter implementation/version in each preset |
| Agent workflows | HyperFrames skills, CLI, SDK; Remotion agent plugins/templates | Better structured instructions, examples, validation and operations for local coding agents | Keep the existing validate → preview → diff → apply gate; tools should not auto-apply generated code without user review |
| Server-side API shape | HyperFrames studio-server and Remotion studio protocol | Reference for editor/API separation, jobs and preview communication | Keep FastAPI as product API; implement bridges instead of running two competing databases |
| Cloud rendering | HyperFrames AWS/GCP packages; Remotion Lambda/Cloud Run | Optional later scale-out backend | Only after local render parity, queue semantics and user-controlled credentials are reliable |

### Recommendation on editor choice

Use **HyperFrames Studio as the external full editor and the primary source of editor/rendering patterns**, because the user specifically wants to preserve its complete experience in a separate window and its HTML/CSS/JS composition model is not React-bound. Integrate features into MotionStudio incrementally through shared concepts and adapters. Keep **Remotion Player/renderer as an evaluated alternate backend**, not a second primary project model. Remotion has a custom license: eligibility and company licensing must be checked for the organization and intended distribution before product integration. HyperFrames is Apache-2.0, but dependencies, bundled assets and individual catalog items still need their own review.

## Settings modules and switchable services

| Settings module | Provider/backends | User controls | Persisted data |
| --- | --- | --- | --- |
| AI text and planning | Existing OpenAI-compatible, Anthropic, Ollama, LM Studio, custom endpoints; optionally HyperFrames-compatible agent workflow | Endpoint, model, key, test, per-stage defaults, enable/disable | Provider reference and masked key metadata in local settings; never project bundle |
| Coding tools | Existing Claude Code, Codex, OpenCode, Gemini, Antigravity, custom CLI adapters | Executable, arguments, model, timeout, test, per-stage selection | Tool config; run logs exclude secrets; isolated temporary run directory |
| Speech generation | Kokoro as built-in local TTS; optional future providers | Voice, language, speed/style if supported, preview, default voice | Voice selection and generated audio asset reference; audio bytes in asset store |
| Transcription/alignment | faster-whisper; SraVaani 1.5 adapter | Model path/download status, device/compute type, language, script preference, model default, retry | Transcript text, segment/word times, confidence/model metadata and editable overrides |
| Render engine | Existing renderer, HyperFrames Producer, optional Remotion Renderer | Default backend, executable/runtime checks, FFmpeg path, quality/output presets | Backend ID and job config; project remains portable |
| External editor | HyperFrames local Studio | Open/stop, port, project mapping, default behavior | Local executable/runtime path and last known health; no credentials |
| 3D | Three.js preview/runtime; Blender via installed MCP or background Blender process | Enable, Blender executable, render mode, asset import/export | glTF/GLB references, camera/light/animation metadata and linked `.blend` source when desired |

## Backend modules to make reusable

The current API is already split into Python modules (`ai.py`, `tools.py`, `renderer.py`, `store.py`, `elements.py`, `generation.py`, `external_tools.py`). The goal should be to make their **service boundaries and contracts** reusable, not to split files for appearance. Below are proposed seams; these are report recommendations only and are not implemented yet.

| Reusable backend module | Current starting points | Responsibility / interface | Reuse and separation |
| --- | --- | --- | --- |
| Project service | `api/main.py`, `api/store.py`, `api/schema.json` | CRUD, schema validation, migrations, archive/delete and project import/export | Shared by web, CLI, integrations and future desktop shell; keep persistence behind repository interface |
| Asset catalog and storage | `api/main.py`, web `/art` and `/media` handling | Upload, safe paths, metadata, thumbnails/probes, tags, license/provenance, references and cleanup | Used by project editor, template registry, audio generation and import/export; storage adapter can later target local or object store |
| Revision/diff service | project version routes and `web/src/Diff.tsx` | Named snapshots, scoped patch, unified diff, restore and audit history | Shared by UI, CLI and AI; one consistent validate-before-apply policy |
| Generation orchestrator | `api/generation.py`, `api/ai.py`, `api/external_tools.py` | Resolve selected provider/tool, construct stage request, timeout/cancel, normalize response and emit usage/error metadata | Independent adapters for API providers and CLIs; keep provider secrets out of project data |
| Provider registry | `api/ai.py`, `api/ai_store.py` | Provider CRUD, model discovery, test connection and stage defaults | Reusable settings service; UI/CLI call same API; encrypt or protect local secrets according to chosen threat model |
| Coding-tool registry/runner | `api/tools.py`, `api/tools_store.py`, `api/external_tools.py` | Tool CRUD, executable/model capability, isolated subprocess lifecycle and result capture | Separate from text-provider protocol but same generation orchestration interface |
| Validation/capability service | `api/program.py`, `api/schema.json`, `api/main.py` | Project/program validation, backend capability declarations and warnings for unsupported bridge features | Called before preview, render, import, apply and CLI operations |
| Preview/render job service | `api/renderer.py`, job routes in `api/main.py` | Submit, queue, progress, cancel, logs, artifact URLs and cleanup | Stable job API with pluggable render adapters: current, HyperFrames Producer, optional Remotion |
| Render adapter contract | `api/renderer.py` | `capabilities()`, `validate(project)`, `preview(project, range)`, `render(project, options, progress, cancel)` | Backend-specific package/module can be switched without editor knowing subprocess details |
| Composition bridge | New module | Translate project/scene/layer/assets to HyperFrames/Remotion representation, return loss report, import mapped projects | Keep upstream formats isolated; report lossy/unsupported fields instead of silently discarding |
| Audio generation service | Kokoro integration and audio routes/assets | Generate speech from dialogue, resolve voice settings, save audio asset/cue and optional transcript/caption cues | Works for UI and CLI; TTS provider is an adapter; generated audio is reusable asset |
| Transcription/alignment service | New module; adapters for faster-whisper and SraVaani | Normalize model output to segment/word-span schema, language options, progress/cancel and editable alignment | Model-specific dependencies/weights live behind adapter; same normalized output for captions and CLI |
| Caption service | `api/score.py`/scene dialogue data as applicable; new module | Caption templates, cue timing, word spans, line breaking, style validation, SRT/VTT export/import | Independent from transcription model and renderer; renderers consume the same cue/style contract |
| Template registry | `api/elements.py`, `api/builtin.py`, `api/store.py` | Versioned typed assets: caption styles, transitions, effects, scene templates, rig definitions, animation clips | Searchable library metadata, preview, provenance/license, version/restore and compatibility declarations |
| Character/rig service | `api/characters_builtin.py`, new module | Character identity, rig/skin metadata, clip compatibility and retarget mapping | Store identity separately from reusable animation; adapters for Rigby2D or other formats |
| 3D scene service | New module | glTF/GLB asset references, scene graph, camera/light, animation selection and preview metadata | Three.js preview and Blender handoff share a declared interchange model |
| External-editor process manager | New module | Check/open/stop HyperFrames Studio, discover port, isolate workspace and report health | UI button and CLI call the same manager; never share DB internals with external process |
| Settings/capabilities service | New module over current settings stores | Enumerate modules, selected/default backend, health/test/status and capability flags | The UI can show enabled, missing dependency, unavailable model, or incompatible project states consistently |
| CLI application service | `api/cli.py`, `api/cli_ext.py` | Stable command groups that call service APIs, machine-readable output and exit-code mapping | No direct DB writes or duplicate business logic; keep CLI optional operations safe and reviewable |
| Skill catalog/runner | New module; generation orchestration | Skill metadata, versioned instructions/resources, required capabilities, parameters, allowed service calls and invocation history | Same skill catalog in UI and CLI; unknown skill shell actions never run silently |
| Plan/workflow service | New module | Editable project plan, ordered/conditional steps, prompt snapshots, outputs, checkpoints, pause/resume, regeneration and run history | Same plan/run records drive UI, API, CLI and scheduled jobs |
| Scheduler service | New module over persistent job store | Timezone-aware one-time/recurring schedules, next-run preview, enable/pause, missed-run policy and status | Scheduler enqueues normal workflow jobs; it must not create a second generation path |
| Annotation/context service | New module | Preview/time/layer anchored comments, image-space coordinates, selected range, prompt inclusion and resolution state | Each regeneration snapshots which annotations/instructions were included |
| Browser automation adapter (future) | Ardia CLI behind external-tool capability interface | Named session/tab tasks for research or approved site interactions; show plan, progress and result evidence | Optional CLI plugin, logged-in profile, narrow allowlist and explicit confirmation for external side effects |

### Backend package layout sketch

```text
api/
  services/       projects, assets, revisions, templates, captions, audio, characters
  providers/      text_api, coding_tools, tts, asr, render, external_editor
  contracts/      project, cue/word-span, template, render-job, capability
  bridges/        hyperframes, remotion, rig-format, gltf/blender
  skills/         catalog, schema, runner, built-in workflows
  planning/       plan model, workflow run, scheduler, annotations
  routes/         FastAPI transport only
  cli/            commands that call the same services
```

This is a logical target, not an immediate requirement to move all existing files. Start by extracting one stable interface at a time and preserve current route behavior during migration.

### In-app Skills section

Treat skills as reusable guided workflows, distinct from provider/tool configuration. Each skill should declare a name, description, version, source/provenance, input schema, required capabilities, allowed service calls, outputs and whether it changes project data. Examples: `Create social video`, `Generate dialogue with Kokoro`, `Transcribe and align captions`, `Apply caption style`, `Build transition`, `Rig character`, `Apply/retarget motion`, `Import HyperFrames project`, and `Prepare render`. Provide a detail view with preview/example, configuration, run history, progress, and enabled state. For edits, the skill returns a proposed validated diff/preview and uses the current explicit apply flow. Add custom skills from a folder/archive with manifest validation; never run an unknown skill's shell steps silently. The shared [design system](../../motionVideo/design.md) should guide HTML pages and the in-app skill screens.

## Planning & Scheduling workspace

### Entry point and layout

Add a distinct `Plan` or `Automation` top-level tab alongside the main editor/library. It opens a separate, full workspace route with its own navigation and three useful views: `Plans` (drafts and scheduled items), `Plan editor` (editable storyboard and settings), and `Runs` (step-by-step execution history). Keep project creation available in this workspace; a plan can create a new MotionStudio project or target an existing one.

| Plan editor area | Behavior |
| --- | --- |
| Brief and output settings | Brief, audience/purpose, format/aspect, duration, target date, language, style references, output location and render backend |
| Selected library content | Search/pick characters, rigs/motions, assets, scene templates, effects, transitions, caption styles and audio; each item previews before selection |
| Editable storyboard | Ordered scenes/steps with duration, background prompt, visual direction, dialogue, speaker/voice, selected assets and expected output |
| Item detail/code panel | Preview the selected item and inspect/edit its source or declarative parameters; validate changes and retain a version/diff |
| AI handoff | Choose provider or coding tool, model, skill, context and either one-go or stepwise mode |
| Schedule controls | Start now, choose date/time/timezone, recurrence, pause, next-run preview, and missed-run behavior |

### One-go and stepwise generation

In **one-go** mode, the agent receives the approved plan, project constraints, selected content references, voice settings and applicable skills, then produces a complete candidate project. Validate it, create a preview, show a structured diff and let the user apply or revise.

In **stepwise** mode, each planned step is a checkpoint (for example: outline → scenes/assets → backgrounds → dialogue/TTS → captions/alignment → animation/effects → project assembly → preview/render). A run step record stores its input snapshot, prompt, selected provider/tool and model, code/config generated, validation result, preview/result links, errors and retry/regeneration lineage. Users can approve/skip/edit a step, regenerate one step with instructions, or continue from a checkpoint. Preserve the exact prompt/context version used for reproducibility, with secrets redacted.

### Preview annotations and regeneration

Let users pause a preview and add a comment anchored to a time/frame, scene, layer, or normalized preview coordinate/region. Examples: “move this title left,” “change this color,” or “keep this character but use a calmer motion.” Save the annotation with author, timestamp, status and target reference. When regenerating, include only selected unresolved annotations, the current plan and scoped scene/layer context. Show the assembled prompt before sending, plus the resulting diff and preview. Keep comments as structured data as well as prompt text so they remain editable and traceable.

### Dialogue, voice and schedule details

Each dialogue line shows speaker, text, language, voice, Kokoro options and generated audio status. Users can preview voices, set a character default, override a line, regenerate a line and align generated captions. The schedule runs the normal saved plan through the same selected provider/tool/render backends; it records each job and must show local machine availability and missing model/tool errors. Do not imply cloud execution unless a remote backend is explicitly configured.

### Persistence contracts

Add separate records instead of overloading the existing project JSON: `Plan`, `PlanStep`, `PlanAssetRef`, `WorkflowRun`, `RunStep`, `PromptSnapshot`, `PreviewAnnotation`, `Schedule` and `ScheduleOccurrence`. Link an applied run to a MotionStudio project/revision. Use revision IDs and asset IDs; snapshot referenced template/model/backend versions where possible. This gives reliable reruns without embedding large media/model files in plan records.

## Future Ardia browser integration

Ardia's official docs describe a CLI that can operate the running browser's logged-in tabs and read/act on pages. On Windows, the installed app exposes this through its optional Command Line plugin; the CLI is not currently verified as enabled. Treat browser actions as a later, separately enabled tool in Settings, not part of the initial automated video-generation path.

Possible later skills include research and summarization, opening a named site in a named Ardia session, preparing a post draft, and user-approved publishing. Store task intent and result summaries, not browser cookies/passwords. Reuse the user's existing signed-in browser session rather than collecting site credentials in MotionStudio. Show the exact account/site/action, preview post text/media, then require confirmation before posting, liking, following, deleting, purchasing or other external side effects. Research can use read-only actions with source links. Scope allowed domains/tabs, expose an immediate stop control and audit action/result timestamps. For credentials/API keys used by other services, keep them in the existing provider/tool secret settings; never map keys into project prompts, schedule records, skill files or browser logs.

## Audio, dialogue and captions

1. **Keep Kokoro as the default speech generator.** A dialogue generation action takes the scene's speaker/text lines, selects the chosen Kokoro voice per character or line, produces audio, and writes the result to the existing asset store and scene/project audio cues.
2. **Preserve existing generated captions.** When speech generation returns known text, create caption cues directly so users are not forced to transcribe their own generated audio. Then run optional alignment to refine word boundaries.
3. **Use ASR as a selectable service.** For faster-whisper, expose explicit language `hi` or `en` and `suppress_blank=False` as requested. Run CPU/Edge int8 when that model artifact is installed. Do not promise a specific ~76 MB footprint without identifying the exact model artifact/quantization.
4. **Offer SraVaani 1.5 for Hindi-English code-switching and word timing.** Its model page describes code-switched transcription that keeps English in Latin script and word-level timestamps. Package size, runtime format, hardware and model license must be verified for the exact downloadable artifact before bundling; treat it as an optional model download, not a dependency bundled into the app.
5. **Make timings editable.** Store each cue with `start`, `end`, text, optional word spans (`start`, `end`, text, confidence/source), speaker, and source audio reference. Timeline edits should support drag, split, merge, nudge, reflow and regenerate-style without rewriting source transcript text. Keep raw model output plus user-edited values for provenance/undo.
6. **Caption templates.** Create named versioned templates for font, size, safe margins, placement, line/word grouping, highlight behavior, background/outline/shadow, entrance/exit, and language/script settings. Preview them against word spans and save user styles as reusable assets.

## Character rigs and reusable animation

Current characters should become **character identity/assets**, separate from motion. A character record references art/mesh/rig and metadata; an animation clip is independent and can be applied to compatible rigs.

| Layer | Model / behavior |
| --- | --- |
| Character | Identity, source artwork/model, skins/variants, voice and tags; no baked-in motion |
| Rig | Skeleton with bones, parent links, bind pose, weights/meshes, constraints, IK, rig version and rig family (human, quadruped, bird, custom) |
| Animation template | Named clip with keyframes/curves, duration, loop, root motion, target rig family, required bone names and mapping rules |
| Retargeting | Map source rig joints to target rig by semantic names and hierarchy; show unmapped joints and preview before apply |
| Dialogue/lip sync | Audio/word timeline and viseme/phoneme tracks drive face controls; fallback to authored mouth poses when no phoneme model is present |

### Candidate 2D rigging tool

Evaluate **Rigby2D** first for user-authored 2D rigs: current project materials describe bones, weighted meshes, IK, constraints, graph/dopesheet editing, reusable poses, skins, rig interchange and web runtimes. Its project/runtime maturity should be evaluated before making it a required dependency. Import/export its documented open format and write an adapter in MotionStudio; do not couple the main project schema to Spine-compatible binary data. Also compare **Bone 2D** as a browser-based option with mesh weighting, IK, physics, curves and Spine/DragonBones import/export. Check license files and actual release status in the exact upstream revisions.

### 3D and Blender

Use **Three.js** for in-app real-time 3D preview and interactive scene composition; use **glTF/GLB** as the exchange format for models, materials, skeletons and animation clips. Use Blender for modeling, rigging, complex animation and final-quality offline rendering when needed. Blender MCP can assist authoring in the live Blender instance; it is an authoring integration, not a substitute for a reliable headless render worker. Define clear import/export and render job boundaries. Start with static glTF, camera/light placement and animation playback before adding in-app 3D rigging.

## MotionStudio CLI

Keep `python -m api.cli` as the stable product CLI and extend it around the existing API rather than letting it bypass validation or database rules.

| Command group | Suggested operations |
| --- | --- |
| `project` | list/get/create/validate/patch/revision/import/export |
| `asset` | list/upload/info/preview |
| `render` | preview, render, status, cancel, download, choose backend |
| `audio` | Kokoro generate dialogue, assign voice, align, inspect/edit caption timing |
| `caption` | transcribe with selected adapter/language, list/edit words, save/apply template |
| `character` | list/import/rig metadata/apply animation/retarget/export |
| `template` | list/create/version/preview/apply caption, transition, effect, animation templates |
| `provider` / `tool` | status, test, list models, choose stage default, invoke generation |
| `hyperframes` | status/open/stop/import/export with explicit project bridge |

CLI commands should print machine-readable `--json` output, return useful exit codes, support timeouts/cancellation, and call the same service APIs as the UI. Generated code follows validate → preview → diff → explicit apply. Never print API keys or send user messages to external services without an explicit user action.

## Suggested delivery phases

| Phase | Deliverable | Why first / acceptance |
| --- | --- | --- |
| 0. Decisions and inventory | Freeze current project schema, render quality baseline, assets, feature map and license review | Makes migration measurable and prevents accidental feature loss |
| 1. Integration foundation | Capability registry, backend interfaces, settings status/test, project version/migration and job progress contract | Enables switching services without UI branches everywhere |
| 2. HyperFrames separate launch | One-click launch/stop/status with clear project-folder semantics | Delivers requested full external editor quickly and independently |
| 3. Integrated timeline and preview | Upgrade main editor UX using HyperFrames ideas/components where compatible; keep MotionStudio schema | Core product value; validate scrubbing and render parity |
| 4. Render adapter | HyperFrames Producer spike behind backend interface, FFmpeg/Chrome checks, parity corpus; Remotion comparison only if needed | Allows deliberate backend selection with rollback |
| 5. Captions/audio | Kokoro dialogue flow, selectable faster-whisper/SraVaani adapters, word-span editor and caption template library | Reuses installed Kokoro and makes generated/transcribed subtitles editable |
| 6. Effects/templates | Versioned transition, effect, caption and motion templates; registry/import workflows | Gives users reusable styles without hardcoding into characters |
| 7. Character rigging | Rigby2D/Bone2D spike, character-motion separation, compatible rig/clip model and retarget preview | High value but distinct data/runtime problem; validate formats before committing |
| 8. 3D | Three.js/GLB in-app preview; Blender handoff and render adapter | Stage static scene first, then rigged animated assets and render support |
| 9. Scale and polish | Cloud rendering, diagnostics, expanded regression suite and migration cleanup | Only after local UX/render parity is dependable |

## Risks and decision gates

- **Remotion licensing:** local source checkout is not sufficient evidence that product distribution/use is covered. Review its current custom license for company size, use case and distribution before shipping.
- **No “thousands of users means fit” assumption:** compare integration activity, issues, release cadence, supported platforms, tests and compatibility for the exact release. An upstream project's test suite does not test MotionStudio's adapter.
- **Composition model split:** HyperFrames HTML compositions, Remotion React compositions and current MotionStudio JSON are different. Select one canonical project model and keep imports/export explicit and honest about unsupported features.
- **Renderer parity:** FFmpeg location alone does not guarantee parity. Browsers, fonts, color management, audio mix, WebGL effects, alpha and timing need regression fixtures.
- **Model weights and runtime:** speech model weights have separate licenses, sizes, dependencies and hardware requirements. Download on demand and show status/footprint.
- **Rig interoperability:** human and animal motion require rig families and explicit retarget maps; arbitrary skeletons cannot safely accept every animation clip.
- **External editor process:** use managed startup/status/stop, port discovery and explicit project paths. Never treat an external editor's files as live-mutated MotionStudio DB records.
- **Blender MCP:** use only for the user's approved local Blender session; background rendering should use a separate controlled process and explicit file paths.

## Sources reviewed

- [HyperFrames repository](https://github.com/heygen-com/hyperframes), [package map](https://github.com/heygen-com/hyperframes#packages), [CLI preview docs](https://github.com/heygen-com/hyperframes/tree/main/packages/cli), [producer](https://github.com/heygen-com/hyperframes/tree/main/packages/producer), [studio](https://github.com/heygen-com/hyperframes/tree/main/packages/studio).
- [Remotion repository](https://github.com/remotion-dev/remotion), [license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md), [Player](https://www.remotion.dev/docs/player), [renderer](https://www.remotion.dev/docs/renderer).
- [Rigby2D](https://github.com/jaisurya-dev-art/rigby2d), [Bone 2D](https://github.com/iamgatz/Bone-2D), [Rive character animation](https://rive.app/use-cases/character-animation).
- [SraVaani 1.5 model page](https://vaani.iisc.ac.in/models/sravaani-1.5), [Project Vaani models](https://vaani.iisc.ac.in/models), [faster-whisper](https://github.com/SYSTRAN/faster-whisper).
- Candidate ~76 MB CTranslate2 int8 model: [Kalam-base](https://huggingface.co/kapturecx/Kalam-base); its model card states CC BY-NC 4.0.
- [Three.js](https://threejs.org/), [glTF](https://www.khronos.org/gltf/), [Blender](https://www.blender.org/).
- Local product sources: `API.md`, `api/ai.py`, `api/tools.py`, `api/renderer.py`, `web/src/model.ts`, and `web/src/Timeline.tsx`.

## Questions to settle before implementation

1. Should HyperFrames open the current MotionStudio project through a generated temporary HyperFrames project, or open a separate native HyperFrames workspace and offer import/export?
2. Is Remotion allowed for the organization under its current license, or should it stay a preview/benchmark-only option?
3. Which rig editor should be the first spike: Rigby2D or Bone 2D?
4. Should ASR model files be downloaded from Settings on demand, with SraVaani as the Hindi/Hinglish default and faster-whisper as the fallback?

## Research findings: studio gaps and model acquisition

### Studio and UI gap review

| Area | Current evidence in `web/` | Gap or opportunity | Recommended improvement |
| --- | --- | --- | --- |
| Navigation/library | `Library.tsx` is a library of generated code elements, while the editor flow is scene-centric | No unified media/template import shelf | Unify assets and reusable elements in a searchable typed library; retain compact scene outline |
| Timeline | `Timeline.tsx` has playback controls, audio/cue handling, zoom and scene/layer editing | Need stronger NLE behaviors and clear library-to-timeline flow | Multi-track lanes, thumbnails/waveforms, snapping, ripple/insert, trim handles, markers, selection groups, keyboard shortcuts and drag/drop |
| Preview | `Preview.tsx`/`Timeline.tsx` provide an in-app stage and controls | Need frame-accurate parity with selected renderer | Central timebase, quality/proxy mode, safe guides, fit/zoom, compare before/after, error overlay and parity status |
| Inspector | `Inspector.tsx` and panels support current layer/project editing | More context-sensitive and dense editor controls | Properties by selected object, multi-select, precise transforms, keyframe controls, presets, undoable changes |
| Media management | API assets and Library exist, but no unified media browser described in product docs | Ingest/discovery and metadata surfacing are fragmented | Search, filters, tags, collections, thumbnails/contact sheet, waveform, duration/resolution, relink/missing states |
| Audio | Project cues exist and Kokoro is separately installed | TTS-to-project and word alignment are not one workflow | Dialogue-to-audio/captions; waveforms, gain/fades, ducking, routing and editable per-word cues |
| Captions | Dialogue/caption support exists in schema and renderer | Word timing, template authoring and language/script controls need a cohesive workflow | Caption lane, word spans, style gallery/editor, safe areas, SRT/VTT, transcript search and manual overrides |
| Character workflow | Current character presets include animation behavior | Identity and motion are coupled; reuse/retargeting is difficult | Character-only assets plus rig, skin and independent clip/template records |
| Effects/templates | Motion/effect presets and scene transitions exist | Breadth, preview, versioning and compatibility need improvement | Typed templates with previews, favorites, history and backend capability labels |
| Project feedback | Revision, diff and preview loop are strengths | Preserve these in new flows | Visible undo/redo, autosave state, revision timeline, compare and recoverable errors |
| Responsive/accessibility | No comprehensive editor accessibility audit in inspected docs | Dense timeline editing can be hard with keyboard/small screens | Keyboard-first actions, focus management, tooltips, scalable panels, contrast and reduced motion |
| Settings | AI provider/tool settings and API health exist | Services need a unified capability/default surface | Backend cards with selection, test, health, missing dependency/model, privacy and license notes |
| Workflow discovery | CLI supports many flows; no dedicated Skills catalog was found | Features remain hard to discover and repeat | Skills hub with guided workflows, examples, required modules and run history |

The strongest UI sequence is **library-first left rail → drag/drop timeline → unified preview/inspector → Kokoro/caption lane → Skills hub**.

### Model download status (verified, not downloaded)

| Model/artifact | Fit | Verified details | Decision |
| --- | --- | --- | --- |
| Kalam-base converted to CTranslate2 int8 | Matches the ~76 MB faster-whisper/CPU hint; Hindi, Indian English and Hinglish | Model card documents explicit `language="hi"`/`"en"` and `suppress_blank=False`; license is CC BY-NC 4.0 | Do not bundle/distribute or use commercially without permission. Need confirmation that local-only noncommercial evaluation is intended before adding it |
| SraVaani 1.5 TorchScript FP16 | Multilingual/code-switching and word timestamps | Official card says ~940 MB and MIT; needs torch/transformers/sentencepiece. Request to the model file returned HTTP 401 because Hugging Face access conditions must be accepted/authenticated | Cannot fetch without an authorized Hugging Face session and accepted conditions. It is not a faster-whisper model |
| SraVaani 1.5 ONNX int8 | Smaller SraVaani deployment candidate | Card says ~590 MB zip, linked through Google Drive rather than HF files listing | Verify official access and checksum before adding |

The earlier assumption that the ~76 MB model was a permissively licensed default was too broad: Kalam-base matches the size/runtime description but is non-commercial. SraVaani is MIT but gated for file access and needs a different inference adapter. Keep them as separate selectable ASR adapters. No model files were downloaded in this research pass.
