# MotionStudio API and agent CLI

MotionStudio exposes a local HTTP API at `http://127.0.0.1:8877` and a command line client at `python -m api.cli`. Run commands from this project directory with the shared `E:\GenAI\.venv` active (or invoke `..\..\.venv\Scripts\python.exe -m api.cli ...`). The CLI uses HTTPX against the running app; it does not read or write the SQLite database directly.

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

`patch --apply` first creates a named revision snapshot, then updates the project. For a `scene` patch, specify `--scene-id`; for a `layer` patch, specify both `--scene-id` and `--layer-id`. The input file is a complete candidate project in all scopes. The CLI copies only the selected scene or layer into the saved project and prints the resulting diff before saving.

`render` prints the queued job immediately by default. Add `--wait` to poll until completion. Add `--output FILE` to wait and download the named result (`final.mp4` by default; use `--file cover.png` to download the cover). `preview` always waits and downloads the selected-scene render.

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
