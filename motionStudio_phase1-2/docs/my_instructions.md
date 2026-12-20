# Motion Video Studio — Product Proposal

## Purpose

Grow the current local brief-and-render app into a local-first motion studio. The current app already has a Python/Skia renderer, FFmpeg output, saved briefs, render jobs, Windows speech, captions, and optional music beds. The proposal adds reusable styles, characters, scenes, animations, effects, audio workflows, and AI-agent support.

## Product principles

- One versioned project model is shared by the UI, renderer, API, CLI, and AI-generated results.
- Every section supports useful prompts and editable code or structured data.
- Users can preview changes before applying them or rendering a video.
- Keep project data, media, database, and renders local. AI generation remains optional.
- Make edits reversible through autosave, undo/redo, version snapshots, comparison, and restore.

## AI Assist at every section

Every editor should have a contextual AI Assist panel. It builds a portable prompt from the selected project, scene, asset, style, timing, format, and current code. Users can choose exactly what context to include and add their own instructions.

### Prompt scope

- One item, such as a character pose, graphic, effect, dialogue line, or music cue.
- Selected parts, such as layers, scenes, timeline ranges, or code blocks.
- A complete scene, including visuals, motion, dialogue, music, and timing.
- A complete video, including story, style, scenes, assets, audio, and delivery settings.
- A targeted revision that changes named details and preserves everything else.

### Accepted AI results

Ask an AI agent or media tool for:

1. Structured project data using the app's versioned schema.
2. Code for the whole project, a scene, an asset, or selected components.
3. A prompt for an external image, video, music, or voice generation tool.
4. Generated media with optional structured metadata.
5. A targeted patch for selected fields.

### AI round-trip workflow

1. Select a scope and choose **Generate prompt** or **Ask AI**.
2. Copy the prompt to any AI agent or generation tool, or use an optional configured provider.
3. Paste or import code, structured data, or media into the matching section.
4. Validate schema, required fields, syntax, asset paths, and compatibility.
5. Preview the change and inspect a before/after field diff.
6. Apply all or selected changes, with undo and version history available.

Every applicable section should offer **Copy prompt**, **Copy full code/data**, **Copy selected code/data**, **Paste/import**, **Validate**, **Preview**, and **Apply**. A response for one scene must not silently change other scenes or project settings.

Code editing should be available for styles, characters, animations, effects, scenes, audio cues, and complete videos. Keep renderer code isolated from UI state. Since user-provided code can access the local account, execute only trusted code and consider time and resource limits for render jobs.

## Proposed sections and capabilities

### Projects and video library

- Create, duplicate, rename, archive, export, and import projects.
- Search and filter renders by art style, tags, date, aspect ratio, duration, status, voice, music, and resolution.
- Show preview images, project details, render status, and quick actions in a gallery.
- Autosave; support undo/redo, version snapshots, comparison, and restore.
- Find missing media and relink files.

### Art style studio

- Create, edit, duplicate, and delete style packs.
- Store descriptions, palettes, typography, layout rules, textures, motion language, and do/don't guidance.
- Add preview images by upload or AI generation, with source and attribution details.
- Apply styles to a whole video, selected scenes, or individual elements, with overrides.
- Filter projects and renders by style.
- Generate style guides, image prompts, or renderer code through AI Assist.

### Code and structured data workspace

- Provide syntax highlighting, formatting, validation, diagnostics, and section-aware copy controls.
- Let users switch between visual controls, structured data, and source code where supported.
- Copy a whole project, scene, element, or selected code/data fields.
- Accept complete or partial code and structured data; map a partial result to the selected item.
- Show schema errors, missing asset references, and before/after differences.
- Save source and generated output together for reproducibility.

### Character studio

- Create characters using visual controls, prompts, uploaded art, or trusted custom code.
- Maintain a library with names, descriptions, tags, styles, source art, variants, thumbnails, anchor points, and compatible animations.
- Preview characters at different sizes and backgrounds; edit, duplicate, archive, or delete them.
- Place multiple characters in scenes and adjust position, scale, rotation, depth, pose, expression, and entrances/exits.
- Keep character definitions separate from reusable animation presets.
- Start with static SVG/PNG or layered vector characters. Add rigged animation later.

### Animation and effects libraries

- Create reusable keyframe animations for entering, exiting, moving, scaling, rotating, fading, bouncing, blinking, talking, gesturing, and camera movement.
- Expose duration, easing, delay, loop, direction, intensity, and target properties.
- Mark presets as universal, style-specific, or compatible with selected character types or rigs.
- Add effects such as blur, glow, shadow, grain, particles, outlines, color grading, transitions, and masks as the renderer supports them.
- Preview effects and animations in isolation or on a selected asset or scene.
- Save, edit, duplicate, and categorize presets.
- Use AI Assist to generate preset definitions, keyframes, or code.

### Scene studio

- Create, edit, duplicate, reorder, and delete scenes.
- Set duration, aspect ratio, background, camera framing, and transitions.
- Manage layers for characters, text, shapes, images, video, effects, and audio cues.
- Add, remove, and reorder elements; edit their properties, data, and code.
- Show a scene prompt alongside its design code and preview.
- Scrub and play scene previews with timing markers and safe areas.
- Save reusable scene templates and replace assets while preserving layout.

### Video timeline and assembly

- Arrange scenes, trim durations, add transitions, and set global style and format.
- Add audio tracks and scene-level cues; provide zoom, snapping, markers, mute, and solo controls.
- Preview the assembled video and open a scene or asset editor from the timeline.
- Show render queue progress, logs, estimates, retries, cancellation, and saved render presets.
- Compare render versions and retain their inputs.

### Voice, music, and sound studio

#### Voice prompt builder

Mix language, accent, voice identity, age impression, gender presentation, pitch, timbre, pace, energy, emotion, delivery, pronunciation, pauses, emphasis, recording texture, context, and script. Support per-line directions, pronunciation dictionaries, and saved prompt presets.

Suggested voice tones include warm, bright, calm, authoritative, friendly, intimate, conversational, documentary, playful, reassuring, urgent, curious, excited, sad, serious, and comedic. Delivery options include natural, announcer, narration, whisper, shout, breathy, raspy, robotic, singing, and character voice. Add controls for pace, pitch, stability, expressiveness, clarity, intensity, pause length, and emphasis.

#### Music prompt builder

Provide fields for genre, mood, tempo, instruments, energy arc, duration, intro/outro, loopability, vocals, era, dynamics, and exclusions. Support a full-video score or separate cues for each scene.

#### Sound effects

Organize effects by category, source/material, action, distance, space/reverb, timing, intensity, duration, and fade. Support layered cues, saved prompts, uploaded or generated files, trimming, volume, and source/attribution metadata.

#### Audio workflow

- Generate prompts for external tools or use optional provider integrations.
- Upload generated audio and attach it to a project, scene, or timeline track.
- Preview, trim, loop, fade, adjust volume, and sync audio to scene timing.
- Keep prompt and source metadata with media, and identify missing files.
- Prompt export and upload should work even when no generation provider is configured. Direct generation depends on provider access and terms.

### Agent and CLI interface

- Provide a documented local API and CLI that operate on the same project model as the UI.
- Support commands to list/create/update assets, inspect schemas, build prompts, import structured results, preview, render, and query job status.
- Publish machine-readable schemas and example workflows for AI agents.
- Make changes reversible and require an explicit option for permanent deletion.
- Let agents request prompts or return structured patches without direct generation-provider access.

## Additional features to consider

- **Prompt recipes:** Reusable prompt templates organized by task and generation tool.
- **Asset provenance:** Track prompt, source tool, creation date, license/attribution, and edits.
- **Consistency checks:** Detect character/style drift, missing dialogue, inconsistent scene timing, and clipped audio.
- **Accessibility:** Edit captions and transcripts, check contrast, and record audio-description notes.
- **Localization:** Add voice and caption tracks for multiple languages while reusing visuals and timing.
- **Brand kits:** Reuse logos, fonts, palettes, lower thirds, intros/outros, and voice identity.
- **Batch variants:** Render multiple aspect ratios, languages, hooks, or styles from one project.
- **Review mode:** Pin comments to scenes or timecodes and track approval status.
- **Template packs:** Import and export reusable local templates with clear licensing and dependencies.
- **Render health checks:** Estimate render size/time and check media, codecs, dimensions, and effect support before starting.
- **Keyboard shortcuts and command palette:** Speed up common editing and navigation tasks.
- **Version comparison:** Review and restore earlier versions, including AI-assisted edits.

## Effort and implementation order

| Capability | Effort | First useful slice |
|---|---|---|
| Style packs, preview images, and filters | Easy to medium | Style editing, thumbnails, tags, and gallery filters |
| Copy full or partial code and scene data | Easy | Copy controls for complete or selected content |
| Contextual AI prompt builder | Easy to medium | Prompt templates with item, scene, and video scopes |
| Paste code/data and apply patches | Medium | Validation, field diff, preview, selective apply, and undo |
| Scene cards and selected-scene preview | Easy to medium | Preview one selected scene with the current renderer |
| Character, scene, and asset libraries | Medium | Metadata, create/edit, previews, and basic placement |
| Voice/music prompt composer and uploads | Medium | Prompt presets, audio library, and scene attachment |
| Agent API and CLI | Medium | Local API and commands for projects, scenes, and renders |
| Keyframed animation and timeline | Medium to hard | Keyframes, easing, scrubbing, and deterministic preview |
| Rigged characters and advanced compositing | Hard | Rig/anchor model and expanded renderer support |
| Direct AI generation integrations | Medium to hard | Add and maintain one provider adapter at a time |

## Recommended technical direction

Use **React and TypeScript** for the studio UI, **FastAPI and Python** for the local API and render orchestration, **SQLite** for searchable project and asset metadata, and keep the existing Python renderer and FFmpeg pipeline behind a stable render interface.

Store large media as files in project folders. Store metadata and relative paths in SQLite. Use a versioned structured project document as the contract shared by the UI, API, CLI, renderer, and AI-generated results. Bind local services to loopback and keep provider integrations optional.

This approach fits the current Python renderer and avoids a full renderer rewrite. A Node backend makes sense if the renderer moves to a JavaScript engine; otherwise it adds another backend runtime without a clear benefit.

## Suggested milestones

1. **Foundation:** Project schema, SQLite migrations, FastAPI CRUD, React shell, and import of existing saved briefs and render history.
2. **Fast visible wins:** Style library, filterable render gallery, scene/code copy controls, contextual AI prompts, and selected-scene preview.
3. **Structured AI round trip:** Paste/import, validation, scoped diffs, previews, selective apply, undo, and version history.
4. **Reusable assets:** Character, effect, and animation libraries; scene editor; placements and previews.
5. **Timeline and sound:** Keyframes, scene assembly, audio prompt composers, uploads, and per-scene tracks.
6. **Agent workflows:** CLI/API documentation, machine-readable schemas, render/status commands, and project bundle export.
7. **Advanced features:** Optional provider integrations, rigged characters, richer compositing, batch variants, and localization.

## Recommended first milestone

Build style packs and filters, render gallery filters, structured scene/code copy controls, selected-scene previews, and contextual AI prompt generation. Include prompts for a whole video, a scene, or a single item from the start. Next, add safe paste/import with validation, visible diffs, previews, and selective apply. This gives the character, animation, effects, music, and voice workflows a common interaction pattern.




but similarly we need everything created using motion graphics only with code and we can enter code for all things to create or edit , show both types like image etc / code motion type 


like we used this code to generate full video with this 

so we can enter these types of code for full or partial like for character and scene and animations, effects for each
and aslo button that shows prompt or json or code format that we can copy to generate any of those like characters, animations, effecets etc


Our current app has a lot of things implemented and some are partially implemented, 
The current app is both motion code based graphics and other kinds of graphics for all like characters, effects , animations, etc

Now we need to update our app with lots of things
1. Modes on topbar like tabs where we can switch between modes, modes : code based graphics mode, current mixed version, 3rd for video mode(video mode will only have things related using characters , effects animations etc artstyle basically it's a prompt builder)
2. In the motion graphics mode we can select various things like art style, colour palette, add edit or generate colour palette, characters, scenes, for each scene we can select different art style or select multiple for a scene, and select animations effects on timeline, can preview also everything seperately and inside timeline also
3. For everything we will have a prompt which is created based on all the selections and things like character, style, animations, effects etc , this is such that we can give any other AI tool the prompt and get back the motion graphic code for whole thing, while for each there is also option to edit code for each element like code for character, animations, scene etc, we can edit delete and save all those, to create new ones or edit existing, also on existing we can modify to create versions of elements and save those also, every step, every element can have both a prompt and also code so for everything prompt gets updated based on selections etc
4. There will also be reference code for all types of elements which we can copy with a click so we can give it to another agent for reference to understand the format and structure of the code 
5. We work on projects, each project follows full flow, i mean everything we are working on can be organised under projects so we can work on multiple projects 
6. Libraries are different than projects, libraries contains all the reference elements, and our own elements that we save or create on library or created and saved during projects.
7.  it's your job to create high quality assets for each element as starter elements of inbuilt elements that come with app. 
Create following high quality assets: 
A. 40 different art styles.
 B. 10 male characters and 10 female characters, 10 fictional characters, 10 cute New kinds of characters be creative like these are creatures never seen before
C. 20 kinds of effects
D. 20 kinds of animations
E. Bg sounds and effects (If you can generate yourself do it, otherwise I'll provide a tool for it later) if you can create then create, if not then add prompts detailed for each so i will generate those. 

8.There will also be option to add, create, generate dialogues for final video for each scene.


Phase wise development: phase 1 create the app
Phase 2 create all the assets including music, art style, characters, animations, effects, sound effects etc

 Note (preview can be seen for all elements in library and every where else in the app)
NOTE ALL ELEMENTS ARE EDITABLE WITH CODE ON MOTION GRAPHIC MODE 
ALSO FIRST SUGGEST ANY FEATURE I MISSED OR YOU COME ACROSS ANY FEATURE OR UI IMPROVEMENT THAT CAN BE ADDED DURING DEVELOPMENT PROCESS SO ADD THOSE 
NOTE: EVERYTHING YOU CREATE EVERY ASSET OF ANY KIND ALWAYS ADD THE DETAILED PROMPT FOR IT WHICH YOU USED TO GENERATE IT, ALSO ALL THE CODE FINAL, SO WE CAN SEE THOSE IN LIBRARY

Phase 3: we create and add api support for LLM and support for chatgpt compatible end points where we can Bring our own key and save those, detailed model selector and option where we can fetch latest models for that provider and models are added automatically, we can add multiple providers, and we can face star models which show up on top of list and also option to manually add models and search models

For each stage of our app we can select different provider or models, while also option in all model related settings where we can set a model as default for a particular stage
Stage is like for character creation or edit we can select model or provider, for scene, for dialogue etc, for each element we can select different model or set default ones

Add any missing this also
For reference can check open source ai related projects like open code, t3code to understand how providers and models are configured
Use luna subagent for research

Phase 4 CLI development
We develop our own cli which we can use will commands to generate any stage of any element, project, anything under projects all kinds of things
All full project flow till final video generation in one go with all inputs, or step by step with inputs
This cli will give generate locations names and links for preview, for this we might need to add new preview component in our app that can be used to preview all kinds of elements without opening full app 

Phase 5 we need add support for apps like opencode, codex, anti gravity, where instead of using API we can use installed CLI on users pc , in settings user will configure locations and other things related to those and they on app everywhere we use api we can also use these tools 
For these tools also proper model selection robust, for reference check t3code on github how it connects all kinds of other cli tools like codex,opencode, anti gravity, claude code etc

NOTE FOR IMPLEMENTATION WE BUILD PHASE 1 FIRST THEN I CHECK THE APP
THE ASK ME FOR NEXT PHASE, WE DO EACH PHASE ONE BY ONE ASK ME EVERY TIME 

