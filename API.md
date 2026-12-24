# MotionStudio API and agent CLI

See [planning, scheduling and local media](docs/studio-workflows.md) for the story workflow and CLI examples.

| Route | Purpose |
| --- | --- |
| `POST /api/planning/{id}/prompt` | Preview the next AI prompt using a validated story snapshot. |
| `POST /api/planning/{id}/run` | Queue a step, an automated draft, narration or export. Returns a run ID. |
| `GET /api/planning/{id}/runs` | Read stored attempts, steps, results, schedule and render IDs for a story. |
| `POST /api/planning/{id}/runs/{runId}/cancel` | Request cancellation. Use the jobs API for a render already handed off. |
| `GET /api/planning/{id}/chats` | Read the last 100 transcript records for a saved story. |
| `GET /api/integrations/skills` | Read local HyperFrames and Remotion guides as text. |
| `GET /api/voice/health`, `GET /api/voice/voices`, `POST /api/voice/start`, `POST /api/voice/generate` | Check or start the installed Kokoro service and create a registered audio asset, cue and word estimates. |
| `GET /api/transcribe/status`, `POST /api/transcribe` | Check offline adapters and transcribe registered media using src, adapter, language and offset. |
| `GET /api/hyperframes/status`, `POST /api/hyperframes/open` | Check the bridge and open a separate workspace for a validated project. |
| `GET /api/hyperframes/workspace/{id}`, `POST /api/hyperframes/stop/{id}`, `POST /api/hyperframes/export/{id}` | Inspect, stop or render a HyperFrames copy. |

The planning ID identifies a saved video. Related videos share a seriesId. Send the complete video under `project` and one of `script`, `storyboard`, `scene`, `auto`, `narrate` or `render` under `action`. For scene edits include `sceneId`. Optional fields include `instructions`, `skill`, `providerId` or `toolId`, `model`, `render`, `at` (ISO timestamp with offset), `repeat` (once, daily or weekly), and `parentId`. For manual replies use `pastedReply` on an immediate script, storyboard or scene request with rendering disabled. A returned candidate is a draft. Save an approved draft through the existing version and project routes.

MotionStudio exposes a local HTTP API at `http://127.0.0.1:8877` and a command line client at `python -m api.cli`. Run commands from this project directory with the shared `E:\GenAI\.venv` active (or invoke `E:\GenAI\.venv\Scripts\python.exe -m api.cli ...`). The CLI uses HTTPX against the running app; it does not read or write the SQLite database directly.

## Start the app

```powershell
python -m api.cli serve
```

The web application and API share port 8877. Interactive API docs are available at `/docs`; JSON Schema is available at `/api/schema`.

## CLI commands

Use `python -m api.cli --help` and `python -m api.cli COMMAND --help` for options. Add `--url http://127.0.0.1:8877` before the command to use a different local API URL.

| Command | Purpose |
| --- | --- |
| `list` | List saved projects. |
| `health` | Check API availability, FFmpeg, and installed Windows voices. |
| `legacy` | List converted legacy project briefs. |
| `get PROJECT_ID` | Print one saved project. |
| `create PROJECT.json` | Create a project from a complete JSON document. |
| `update PROJECT.json` | Replace the saved project with the same ID. |
| `assets list` | List registered assets. |
| `assets upload FILE` | Upload an image, video, or audio asset. |
| `schema [--output FILE]` | Print or save the project JSON Schema. |
| `validate PROJECT.json` | Validate a project through the API and print warnings. |
| `prompt PROJECT --scope SCOPE --instructions TEXT [--context FILE]` | Build a prompt using project context. PROJECT may be a saved ID or JSON filename. |
| `patch PROJECT_ID PROJECT.json [--scope project\|scene\|layer]` | Show a unified before/after diff. This is a dry run unless `--apply` is passed. |
| `render PROJECT [--scene SCENE_ID] [--wait] [--output FILE]` | Queue a full-project render, or a selected scene render. PROJECT may be a saved ID or JSON file. |
| `preview PROJECT SCENE_ID --output FILE` | Render just one scene, wait for completion, and download `final.mp4`. |
| `status JOB_ID` | Show the current job record. |
| `cancel JOB_ID` | Cancel a queued or running job. |
| `export PROJECT_ID --output FILE.zip` | Download the portable project bundle. |
| `import-bundle FILE.zip` | Import a project bundle. |
| `serve` | Start the local web app and API. |
| `ai status` | List providers (keys masked), stage defaults, global default. |
| `ai generate --stage S --prompt-file F [--provider P --model M] [--output FILE]` | Run one raw generation for any stage and print the reply (and metadata on stderr). |
| `element list [--kind K] [--origin builtin\|user]` | List library elements. |
| `element new --kind K --name N [--code-file F] [--data FILE] [--tags a,b]` | Create a library element; prints the id and preview link. |
| `element get ID` | Print one element with its version list. |
| `element code ID --file F` | Replace element code (saves the previous state as a version). |
| `element prompt ID` | Print the element's stored generation prompt. |
| `element versions ID` / `element restore ID --version V` | Inspect and restore element versions. |
| `element preview ID` | Print the standalone preview URL for an element. |
| `generate --element ID [--instructions T] [--provider P] [--model M] [--apply]` | AI-revise a library element: prompt → provider → validate → unified diff → apply as a new version (dry run without `--apply`). |
| `generate --project PID --scene-id SID [--instructions] [--apply]` | AI-generate the scene program: same validate → diff → apply loop, applied as `scene.code` with a revision snapshot first. |
| `new-project NAME [--width --height --fps --scenes N --duration S]` | Create a blank project; prints the preview link. |
| `wizard` | Step-by-step interactive flow: name, format, scenes, art style, optional AI generation, optional render. |
| `fullflow SPEC.json [--render] [--wait]` | Full project flow to final video in one go: create → AI-generate scene programs → render; prints locations and preview links (REQ CLI-2). |
| `preview-link --element ID \| --project PID \| --project PID --scene SID` | Print standalone preview URLs. |

`patch --apply` first creates a named revision snapshot, then updates the project. For a `scene` patch, specify `--scene-id`; for a `layer` patch, specify both `--scene-id` and `--layer-id`. The input file is a complete candidate project in all scopes. The CLI copies only the selected scene or layer into the saved project and prints the resulting diff before saving.

`render` prints the queued job immediately by default. Add `--wait` to poll until completion. Add `--output FILE` to wait and download the named result (`final.mp4` by default; use `--file cover.png` to download the cover). `preview` always waits and downloads the selected-scene render.

## Standalone preview routes (Phase 4)

A lightweight preview page (`/preview/...`) works without opening the full editor and is
linked from every CLI generation output (REQ CLI-2/CLI-3).

| Method and route | Purpose |
| --- | --- |
| `GET /preview/element/{id}` | The preview page for any library element. |
| `GET /preview/scene/{projectId}/{sceneId}` | Scene preview: live code-program playback, or a render action for visually composed scenes. |
| `GET /preview/project/{pid}` | Project summary with scene list, durations, and latest render links. |
| `GET /api/preview/element/{id}` | Preview payload: element + draw/motion rows or palette/dialogue data. |
| `GET /api/preview/sound/{id}` | WAV synthesis of a sound element's score program. |
| `GET /api/preview/scene/{pid}/{sid}` | Program rows for a code-scripted scene. |
| `GET /api/preview/project/{pid}` | Project summary + latest completed render. |
| `GET /api/jobs/{jid}` | Slim job record (no embedded project) for status polling. |

The `fullflow` spec file: `{name, id, width, height, fps, duration, scenes: [{name, duration,
style?, caption?}], generate: bool, render: bool}` — `generate` uses the stage-default AI
backend (or the single configured provider), validates every generated program, and applies
scene code only after validation passes.

## AI providers, models, and stage defaults (Phase 3)

Bring-your-own-key ChatGPT-compatible endpoints, Anthropic-compatible endpoints, and local
servers (Ollama, LM Studio). Keys are stored in the local database only, returned masked
(`••••` + last 4), never logged, and never included in exported bundles. AI stays optional:
with zero providers configured every route below still answers and the rest of the app is
unchanged.

| Method and route | Purpose |
| --- | --- |
| `GET /api/ai/config` | One call for the settings UI: providers (masked), models, stage defaults, status. |
| `GET /api/ai/status` | Quick boot payload (provider count, configured stages). |
| `POST /api/ai/providers` | Add a provider `{name, kind, baseUrl, apiKey, notes}`. kind: openai, anthropic, ollama, lmstudio, custom. |
| `PUT /api/ai/providers/{id}` | Update fields; empty `apiKey` keeps the stored key. |
| `DELETE /api/ai/providers/{id}` | Remove a provider (models and defaults referencing it are cleared). |
| `POST /api/ai/providers/{id}/test` | Connection test with a one-token completion; returns ok/message/latency. |
| `GET /api/ai/providers/{id}/models?q=` | List models, starred pinned first. |
| `POST /api/ai/providers/{id}/models/refresh` | Fetch the provider's latest models (OpenAI `GET /models`, Anthropic `GET /v1/models`). |
| `POST /api/ai/providers/{id}/models` | Add a model id manually. |
| `DELETE /api/ai/providers/{id}/models/{mid}` | Remove a model from the list. |
| `POST /api/ai/providers/{id}/models/{mid}/star` | Toggle the star; starred models pin to the top of every list. |
| `GET /api/ai/stages` | Stage registry with resolved defaults. |
| `PUT /api/ai/stages/{stage}` | Set the default backend/model for one stage. |
| `GET/PUT /api/ai/default` | Global default backend/model. |
| `POST /api/ai/generate` | `{stage, prompt, instructions?, providerId?, model?, maxTokens?}` → `{text, provider, model, elapsed_ms}`. The reply must go through the standard validate → preview → diff → apply loop in the caller. |
| `POST /api/ai/dialogue` | Propose dialogue lines for a scene `{project, sceneId, instructions?}` → `{lines[]}`. Not applied automatically. |

Stages: `character, scene, animation, effect, style, palette, sound, dialogue, video, patch`.

## External coding-agent tools (Phase 5)

Installed CLIs (claude code, codex, opencode, gemini, antigravity, custom) as alternative
AI backends. Tool runs receive the generation prompt only, run in a throwaway directory
with a minimal environment, and their reply flows through the same validate → preview →
diff → apply loop as provider replies.

| Method and route | Purpose |
| --- | --- |
| `GET /api/tools/list` | Configured tools with kind presets `{exe, baseArgs, modelFlag, listModels}`. |
| `POST /api/tools/list` | Add a tool `{name, kind, path, args?, template?, modelFlag?, timeoutSec?, notes?}`. kind: claude, codex, opencode, gemini, antigravity, custom. |
| `PUT /api/tools/list/{id}` | Update fields (path, args, timeout, enabled, ...). |
| `DELETE /api/tools/list/{id}` | Remove a tool; models and defaults referencing it are cleared. |
| `POST /api/tools/list/{id}/test` | One tiny invocation through the tool; returns `{ok, message, latencyMs}`. |
| `GET /api/tools/list/{id}/models?q=` | Tool models, starred pinned first (REQ EXT-4). |
| `POST /api/tools/list/{id}/models/refresh` | Fetch models where the tool supports listing (opencode `models`). |
| `POST /api/tools/list/{id}/models` | Add a model id manually. |
| `DELETE /api/tools/list/{id}/models/{mid}` | Remove a model (path-style; ids may contain slashes). |
| `POST /api/tools/list/{id}/models/star` | Toggle the star on `{id}` in the body. |
| `GET /api/tools/status` | Tool count payload. |
| `POST /api/ai/generate` | Same route as Phase 3; pass `toolId` (or `backend:"tool"`) instead of `providerId` to route through a tool. |

Kind presets (how the prompt reaches the tool): claude `[-p, --output-format, json]` stdin;
codex `[exec]` stdin; opencode `[run]` stdin + `models` listing; gemini `[]` stdin;
antigravity `[-p {prompt}]` as argument; custom builds from `path`, `args`, and a
`{prompt}` template placeholder.

## API routes

All request and response bodies use JSON except multipart upload and downloadable files.

| Method and route | Request | Response / behavior |
| --- | --- | --- |
| `GET /api/health` | — | `{ffmpeg:boolean, voices:string[]}` |
| `GET /api/schema` | — | JSON Schema for `Project` |
| `POST /api/validate` | `Project` JSON | `{warnings:string[]}`; invalid projects return 422 |
| `GET /api/projects` | — | `Project[]` |
| `POST /api/projects` | Complete `Project` | Saves and returns the project |
| `PUT /api/projects/{id}` | Complete `Project` with matching ID | Replaces and returns the project |
| `GET /api/projects/{id}/versions` | — | `Revision[]` |
| `POST /api/projects/{id}/versions` | `{name:string}` | Creates and returns a snapshot `Revision` |
| `GET /api/assets` | — | `Asset[]` |
| `POST /api/assets` | Multipart `file` | Uploads and returns an `Asset` |
| `PUT /api/assets` | `Asset` JSON | Registers/updates metadata |
| `GET /api/jobs` | — | `Job[]`, including status and progress |
| `POST /api/jobs` | `{project:Project, scene:string}` | Queues a render and returns a `Job`; `scene:""` renders the whole project |
| `POST /api/jobs/{id}/cancel` | — | Cancels and returns the `Job` |
| `GET /api/jobs/{id}/files/{filename}` | — | Downloads a job file such as `final.mp4`, `cover.png`, or `captions.srt` |
| `POST /api/prompt` | `{project,scope,instructions,context}` | `{prompt:string}` |
| `GET /api/projects/{id}/bundle` | — | Downloads a ZIP with project JSON and available referenced assets |
| `POST /api/bundle` | Multipart `file` containing a ZIP | Imports a project and assets; returns the imported `Project` |
| `GET /api/legacy` | — | Converts saved legacy briefs into `Project[]` |
| `GET /api/legacy-jobs` | — | Lists legacy render jobs |
| `GET /api/legacy-jobs/{id}/files/final.mp4` | — | Downloads a legacy render |

## Project JSON

The exact strict schema is served at `/api/schema` and its TypeScript source types are in `web/src/model.ts`. The top-level `Project` contains `version`, `id`, `name`, `tags`, `archived`, `width`, `height`, `fps`, `styles`, `scenes`, `presets`, `characters`, `templates`, `audio`, `speech`, `voice`, `captions`, and `markers`. Use even canvas dimensions. IDs must match `[A-Za-z0-9_-]{1,64}`. Asset sources use `/art/<filename>` or `/media/<filename>`; scene/style backgrounds may also be `#rrggbb`.

Layer `x` and `y` are center coordinates in percent. Text `size` is percent of canvas height; image and shape `size` is percent of canvas width. Layers are ordered back to front. A preset's `kind` is `motion` or `effect`; effect actions are `Shadow`, `Glow`, `Blur`, and `Grayscale`. Scene audio cues reference a scene ID, or use an empty `scene` string for project-wide audio.

## Agent workflows

### Read and validate a project

```powershell
python -m api.cli list
python -m api.cli get demo_project
python -m api.cli get demo_project > project.json
python -m api.cli validate project.json
```

### Prepare and review a scoped edit

First get the complete project JSON and edit only the desired scene or layer in a copy. Run the patch without `--apply` to inspect the unified diff. Applying creates a revision before replacing the project:

```powershell
python -m api.cli patch demo_project candidate.json --scope scene --scene-id opening
python -m api.cli patch demo_project candidate.json --scope scene --scene-id opening --apply --name "Opening scene edit"
```

### Ask for a prompt, then render

```powershell
python -m api.cli prompt demo_project --scope scene --instructions "Make the opening feel calm and cinematic" --context notes.json
python -m api.cli preview demo_project opening --output preview.mp4
python -m api.cli render demo_project --wait --output full.mp4
```

### Exchange a project with its assets

```powershell
python -m api.cli export demo_project --output demo_project.zip
python -m api.cli import-bundle demo_project.zip
```

Project records and render jobs persist under `data/`; uploaded media lives in `data/media`, and render files live in `data/renders`.

