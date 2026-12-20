# MotionStudio

A local motion editor for Windows. Build a film from scenes, animate text and artwork, add audio, and export MP4s with the existing FFmpeg installation. The editor, Python API, SQLite database, media, and render history live together in this folder. MotionVideoStudio remains separate.

## Start on this PC

The latest release is `motionStudio_phase5_with_tests`. Run `pnpm dev` from this folder to start the API and React development server together, or `pnpm start` to start the API and built React preview together. Stop either command with Ctrl+C.

To run in a terminal instead, use PowerShell.

```powershell
Set-Location E:\GenAI\MotionStudio\motionStudio_phase5_with_tests
pnpm dev
```

Development UI: <http://127.0.0.1:5173>. Built preview: <http://127.0.0.1:4174>. The API is at <http://127.0.0.1:8877>.

## First setup or rebuild

Use Windows, Python 3.12, Node 22 with pnpm, and FFmpeg with H.264 and AAC. The renderer points to `E:\programs\ffmpeg\ffmpeg-9.1-essentials_build\bin\ffmpeg.exe`. If FFmpeg moves, update `FFMPEG` in [api/renderer.py](api/renderer.py). Keep ffprobe beside it for media tests. Windows speech uses installed System.Speech desktop voices. The app uses Georgia, Arial and Impact from Windows Fonts.

```powershell
Set-Location E:\GenAI\MotionStudio\motionStudio_phase5_with_tests
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
pnpm dev
```

Setup uses the shared `E:\GenAI\.venv` Python environment, installs runtime and test Python requirements, installs frontend dependencies with pnpm from `web\pnpm-lock.yaml`, builds the frontend, and checks FFmpeg. v0, phase 1–2, and phase 5 with tests use the shared Python environment and pnpm. Internet access is needed to fetch missing packages.

## Make a first video

1. The first launch seeds **Into the Wild**, a 30-second project with five illustrated landscapes, a moving flock, animated titles, and original music. Open the project name to duplicate it or create a new project. Blank projects inherit the current libraries and delivery format.
2. In **Scenes**, drag rows to reorder them. Use the row menu to duplicate a scene or save it as a template. Set timing, camera, art style and transition in the inspector.
3. Click an element on the canvas to move it. Use **Layers** to set its size, angle, opacity and stacking order. Choose **Motion** to apply or edit animation and effect presets. Keyframe times run from 0 to 1 over the preset duration.
4. Import local media in **Media**. Supported files include PNG, JPEG, WebP, MP4, MOV, WebM, WAV, MP3, M4A and OGG. Browser playback depends on the codecs. For transparent character art use PNG or WebP. Choose **Characters** to place a copy of saved artwork.
5. Scrub the ruler or click a clip. Drag its right edge to change duration. Use the scissors to split, the magnet to snap and the flag to toggle a marker. A split copies scene-local animation and restarts its timing. Attached audio cues retain their original start.
6. **Audio** supports uploads, prompt composition, trim, volume, looping, fade, mute and preview solo. Attach a cue to the whole project or to a scene. A scene cue starts relative to the scene and can overlap the next scene. Windows narration is synthesized during export. Keep each line short enough to fit its scene.
7. **Export** renders a scene or the whole video. Pick resolution and frame rate, then start the export. **Renders** shows progress, estimated time, cancellation, retries, previews, downloads and input comparison. The render worker tries Quick Sync, NVENC, then CPU x264. Captions are burned in and written to SRT when enabled and populated.

## AI providers (Phase 3)

**AI Assist** can now run a configured provider directly instead of only copying prompts.
Open **Project settings → AI providers & models** to add one or more providers: OpenAI,
Anthropic, or any ChatGPT-compatible endpoint, plus local servers such as Ollama and LM
Studio. Bring your own key — it is stored in the local database only, shown masked, and
never included in exports or logs.

- **Test** checks the connection, **Models** fetches the provider's latest model list;
  models can also be added manually and searched.
- **Star** the favorites: starred models pin to the top of every model list.
- **Stage defaults**: every stage (character, scene, animation, effect, style, palette,
  sound, dialogue, full-video, patch review) can use its own provider and model, with a
  global default for the rest.
- AI Assist gains **Run with AI** (with a per-call model picker); the reply lands in the
  Data tab and must pass validate → preview → diff → apply before anything changes.
  The element editor gains **Ask AI to revise**, and scene dialogue gains **Generate
  with AI** (proposed lines are reviewed before being added).
- With no providers configured the app works exactly as before; prompts remain copyable.

## Generation CLI and standalone preview (Phase 4)

`python -m api.cli` now drives the full generation flow from a terminal (see API.md for
the complete list):

- `ai status` / `ai generate` — inspect providers and run one generation for any stage.
- `element list|new|get|code|prompt|versions|restore|preview` — manage every library
  element and print its standalone preview link.
- `generate --element ID` or `--project PID --scene-id SID` — build the prompt, call the
  stage's model, validate the program, show a unified diff, and apply only with `--apply`.
- `new-project`, `wizard`, `fullflow SPEC.json` — whole-project flows to a final video,
  one-go with all inputs in the spec file, or step-by-step interactive. Outputs always
  report generated locations, names, and preview links.

Every `/preview/...` link opens the lightweight preview page (no editor): canvas playback
for code elements and scenes, WAV playback for sounds, palette swatches, dialogue tables,
and per-scene render actions. Build it with the frontend build; the CLI links work while
the local app is running.


## External AI tools (Phase 5)

Installed coding-agent CLIs can replace API providers everywhere the studio uses AI:
**Claude Code** (`claude -p --output-format json`), **Codex** (`codex exec`), **OpenCode**
(`opencode run`), **Gemini CLI** (`gemini -p`), **Antigravity** (`agy -p`), or any custom
command. Open **Project settings → External AI tools** to add one: give it the executable
path (or a name found on PATH), pick the tool type, set a timeout, and **Test** runs one
tiny prompt through it.

- The prompt is piped on stdin (past Windows' command-line length limit); the reply is
  parsed from the tool's JSON envelope where it has one, plain stdout otherwise.
- Tools run in a throwaway folder with a minimal environment — they never see app data,
  app env vars, or provider keys. Their own login (in your user profile) is what they use.
- **Models**: add ids manually everywhere; OpenCode tools can fetch their list
  (`opencode models`). Starred ids pin first, per-stage defaults work exactly like
  providers' (REQ EXT-4).
- `pnpm test:live-tools` checks the real OpenCode, Codex, and Antigravity CLIs
  through the app's tool and generation routes. It is opt-in and requires those
  CLIs to be installed and authenticated. The regular mocked suite stays safe to
  run without model accounts or network access.
- Every model picker now lists enabled tools next to providers; each stage can default to
  a provider **or** a tool, and `ai generate --tool ID` / `generate --tool ID` route
  through one directly. Results always pass the same validate → preview → diff → apply
  loop — nothing is applied silently.
- With zero providers and zero tools configured the app keeps working exactly as before
  (prompts stay copyable).

## AI Assist and project data

AI Assist builds a portable prompt locally. Choose the selection and check the included context before sharing it with a tool of your choice. For a small revision, select a scene, open **Data**, and paste an object like this.

```json
{"duration": 7.5, "camera": "Pan left"}
```

**Validate & preview** checks the proposed project and shows a field diff. Uncheck changes to exclude them, then apply. Arrays supplied in a patch replace the corresponding array. Use a layer scope to edit a single layer. The editor accepts declarative v1 JSON. It does not execute pasted Python or JavaScript. Generated media can be imported separately.

[API and CLI guide](API.md) · [Project schema](api/schema.json) · [Example project](api/example.json) · [Live API docs](http://127.0.0.1:8877/docs)

## Shortcuts and recovery

| Shortcut | Action |
| --- | --- |
| Space | Play or pause from the canvas or timeline |
| Left / Right | Step one frame, or hold Shift to step one second |
| Ctrl+K | Search commands and scenes |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo outside text fields |
| Ctrl+S | Save now |
| Escape | Close a dialog or clear the canvas selection |

Changes autosave to SQLite. Undo history is kept in the current editor session. Save named snapshots in **Version history** for durable comparison and restore. The settings button changes the theme, project name, tags and format. The question mark replays the tour.

- **Project library → Save bundle** creates a portable ZIP with project data and referenced files. JSON exports alone contain paths. Importing a bundle remaps conflicting media names. Bundles exclude render and snapshot history.
- **Legacy** reads saved briefs from the sibling `motionVideo\MotionVideoStudio\saved` folder. Opening one creates a converted copy with editable text and timing. Old Python designs, music and style engines remain in the original project. **Renders** can play completed legacy MP4s still in their original folders.
- Back up the whole `data\` directory with the app stopped. It contains `motionstudio.sqlite3`, uploaded `media\`, and `renders\<job-id>\`. Each completed render includes `project.json`, `render.log`, `cover.png`, `final.mp4` and optional caption or speech files. Keep `web\public\art` for built-in media.
- Use one editor tab per project. Save before switching between the browser and CLI, then reload to see external edits. The local API trusts programs on this computer and binds to loopback. Keep it off public networks.

## Development

Run the API and React together from this folder:

```powershell
pnpm dev
```

```powershell
pnpm start
```

`pnpm dev` uses Vite at <http://127.0.0.1:5173> and proxies API requests to port 8877. `pnpm start` serves the built React app at <http://127.0.0.1:4174> alongside the API. Build first with `pnpm build`.

```powershell
pnpm check
pnpm build
pnpm test
pnpm test:phases
pnpm smoke
```

The API tests use temporary databases. The renderer tests require the FFmpeg tools above. Run the optional browser smoke check against a running server with the sample project open and Chrome installed using `cd web` followed by `node smoke.mjs`. The browser test saves screenshots in `data\`. [create_demo.py](create_demo.py) regenerates the supplied artwork, music and example JSON. It overwrites those source files and leaves saved project records alone.

## Scope and troubleshooting

- If the UI is missing, rebuild `web\dist` and restart the server. If port 8877 is in use, check which app owns it. The previous MotionVideoStudio uses a different port.
- Preview uses browser text layout, video decoding and audio playback. Skia and FFmpeg determine final text metrics, color and timing. Export a selected scene to check the result, especially with long titles, non-Latin fonts and portrait layouts.
- The current release uses static character artwork, keyframed transforms and four effects. Direct AI provider calls, skeletal rigs, advanced masks, multilingual tracks, collaboration, and automatic batch variants are outside this release.
- Uploaded files are limited to 512 MiB each. Bundles allow up to 1 GiB uncompressed. Use **Media** to relink an existing asset. Render warnings identify missing referenced paths.

