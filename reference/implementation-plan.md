# MotionStudio implementation plan

## What we found

Three GPT-6 Luna High reviews covered the active React editor, FastAPI and CLI, and the media pipeline. The current editor saves a complete strict v1 document on a debounce. A document holds one linear video. The asset shelf and reusable code library already coexist. Code editing, scoped AI proposals, revisions and export work against a single document. The renderer currently chooses hardware automatically, applies one subtitle per scene and delegates speech to Windows. Kokoro v1 has a separate local API. The agent runner uses disposable working directories. See [product research](comprehensive-editor-plan.md) for the full feature map.

## Intended path through the app

1. Start in Studio with a searchable library. Keep scenes, visual properties, direct code, AI Assist, audio, version history and the existing video prompt view accessible. Switch to Plan for a full workspace or Skills for reusable instructions.
2. Create a project with a format, frame rate, short or long duration and quality. Add stories under it, each with independent scenes, timeline parts, output, draft and history. Existing records form a project with one story. Use the current story as the first project member. New stories inherit format and reusable styles. Each scene can start a named part. Calculate part ranges from scene order so trims and reordering move boundaries naturally.
3. Write the brief and script or ask the configured model/tool to write them. Pick library references, preview and edit content. Provide per-scene art direction, captions, dialogue and voice. Pause preview, pin feedback to a scene, time and coordinate, select notes to include, and inspect or copy the prompt.
4. Run script, storyboard and scene edits individually or as one automated sequence. Keep a persistent queue, exact prompts, generated text/code, validation, previous attempts and results. Preview and compare candidates. An explicit apply creates a revision. Auto render and scheduled work render a separate validated snapshot, leaving the open editor safe from stale writes. Show the job and downloadable artifacts. Run later at a chosen local time or repeat with a visible next occurrence. A local scheduler requires the API running.
5. Export the story, part or scene with custom settings using the existing FFmpeg. Preserve the original render defaults on existing projects. Keep conversation records inside ignored MotionStudio/data and outside portable exports. External tool vendors may still keep native history elsewhere.

## Delivery and parallel work

| Owner | Independent work suitable for parallel implementation | Shared contract / review |
| --- | --- | --- |
| Luna High A | Durable runs, prompt and result history, scheduler, tool transcripts and CLI | API router registered by main. Validate every candidate. Use existing generation and render functions. No direct edits to active videos. |
| Luna High B | Library discovery, drag/drop, named part editing, clip manipulation and timeline polish | Panels, Library, Timeline and scoped CSS. Scene.part marks a boundary. Studio context stays compatible. |
| Luna High C | Kokoro adapter, voice choices, editable captions and templates, preview/render sync, FFmpeg encoding | Separate audio router and panel. Shared typed fields registered by main. Respect local voice service availability. |
| Lead | Schema, story grouping, presets, navigation, AI planner, review, Skills, scheduling UI, integration and final build | Own shared entry points. Resolve settings/assist collision, save races, duplicate IDs, route order, stale results, narrow layouts and user-facing errors. |
| Later independent tasks | More preset data, accessibility copy, CLI examples, format adapters, library metadata and model manifests | Small bounded tasks are suitable for less capable models after contracts settle. Review integration and permissions centrally. |

## Review before implementation

- **Persistence.** Keeping separate story documents lets the current renderer, bundle and CLI continue to address a single video. Add optional group and part fields. Keep draft metadata portable, separate private run history from project exports. Make the project picker show the relationship.
- **Safety of automated work.** Pin a snapshot when scheduling. Validate generated JSON and sandbox code on the server. Keep requests bounded, handle restart and duplicate dispatch, surface missing providers, avoid secrets in transcripts. Preserve prior output when retrying or cancelling.
- **Experience.** The existing AI settings and assist dialogs share a key. Separate them. Use the shared design guide, existing theme, preview and picker. Show useful empty states and keyboard alternatives to dragging. Distinguish estimates from measured word timings.
- **Dependencies.** Prioritize the connected project → AI script → editable video → export path. Independent integrations include a managed HyperFrames launch and scene exchange, optional external rig and 3D tools, and model-based alignment where weights exist. Full rig retargeting, lossless round trips, new renderer parity and gated model acquisition require separate validation. Ardia publishing is explicitly future work.
- **Acceptance review.** Follow create, add story, mark part, build prompt without credentials, run or regenerate, inspect, schedule, apply, edit in Studio and export through the code. Build the active frontend. Keep the stale frontend out of scope. Record what is available and any external requirements at handoff.
