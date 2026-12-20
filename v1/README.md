# MotionStudio v1

This directory is the working copy of MotionStudio. The React editor lives in `web-astra/`. The API, renderer, CLI, built-in library and project store live in `api/`. The phase 5 source remains separate.

## Running locally

From PowerShell, start both development servers with

```powershell
Set-Location E:\GenAI\MotionStudio\v1
pnpm dev
```

Open [Studio](http://127.0.0.1:5196/). FastAPI runs at [127.0.0.1:8896](http://127.0.0.1:8896/docs). On Windows, edits to Python files under `api/` reload the API after queued and active renders finish. Use Ctrl+C in the launching terminal or run `stop.bat` to stop development. Start only one stack at a time.

The runners use the shared `E:\GenAI\.venv\Scripts\python.exe` directly. No activation or second environment is required. On a fresh checkout with Python, Node, pnpm and FFmpeg available, run `.\setup.ps1` once. It installs the Python and locked frontend dependencies, builds and checks FFmpeg. To refresh only frontend dependencies run `pnpm --dir web-astra install --frozen-lockfile`.

For a production build run `pnpm build`. Then use `pnpm start` for the built Vite preview on port 4196 plus the API, or double-click `start.bat` for a single local server on port 8896 serving both the editor and API.

## Editing a film

1. **Studio** opens with *Solstice*, an editable four-scene, 24-second score and animation. Its initial sources are in [src/film](web-astra/src/film). The first edit saves a project in v1. The project menu creates, opens and manages projects. The editor remembers your last project and workspace in this browser.
2. Scrub the timeline, play with Space and select a scene, layer or cue to edit it. Use the plus controls to add content. Use **Code** on an item to open its program. Ctrl+S saves project changes. Ctrl+Z and Ctrl+Shift+Z undo and redo outside text editors.
3. **Motion Code** lets you select a scene, layer, sound, style, preset or whole video. Edit Python or JSON, then **Validate & preview**. Inspect the changed fields, compare before and after, and **Apply**. Unapplied edits are drafts. A scene program takes precedence over the whole-video program. The override checkbox can clear those scene programs on application. Layer programs still render over the base picture.
4. Use the left rail for characters, animations, effects, backgrounds, art styles, palettes, sounds, dialogue and snippets. In Studio use the library icon by Scenes for scene templates. Search, preview, edit a copy of a reference or create an element. **Insert in studio** places it in the current project. Animations and effects use the selected layer, falling back to the top layer. Inserting a background replaces the scene drawing program. Media manages uploaded files.
5. **Prompt & AI** in the library and **Prompt** in the inspector expose an editable request. Configure a provider and API key or a local tool under settings. Codex, OpenCode and Antigravity require their respective CLIs and authentication. Inspect the full prompt before sending it to a provider or tool. You can also copy it out and paste the resulting code back in.
6. **Automate** builds a prompt from your selections. Choose whole video, current scene or one request per scene. Review the preview, select the scenes to apply and optionally queue a render. Scene-by-scene generation uses the configured scene default and makes one request per scene.
7. **Export** manages renders. The browser preview is approximate. Verify final typography, speech, audio and timing in the rendered video.

## Local data and checks

The app uses `data/motionstudio.sqlite3`, `data/media/` and `data/renders/` here. The migration used a point-in-time SQLite backup. Projects and settings do not synchronize with phase 5. Keep the local data directory private and back up both the database and media. Starter artwork is in `web-astra/public/art/`.

Run `pnpm test`, `pnpm check` and `pnpm build` from this directory. With the development stack running, `pnpm smoke` exercises the UI in headless Edge. See [test instructions](TESTS.md), [API](API.md), [project contract](CONTRACT.md), [original SRS](docs/studio-prompt.md) and [findings](USEFUL_FINDINGS.md).
