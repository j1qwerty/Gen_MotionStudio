# MotionStudio — UI Specification

**Status:** New reference document (December 2026). Describes the shipped workspace: layout, panels, dialogs, interaction model, theming, and shortcuts. Supersedes the external `motionVideo/design.md` reference for this codebase. Source of truth: `web/src/` (shell in `main.tsx`, panels in `Panels.tsx`, dialogs in `Dialogs.tsx`, stage/timeline in `Timeline.tsx`, inspector in `Inspector.tsx`).

---

## 1. Design language

- **Typography:** Inter Variable for the UI; Georgia, Arial, Impact as the three editor font choices inside video content.
- **Icons:** Lucide icon set throughout; icon-only buttons always carry tooltips and aria-labels.
- **Theming:** Light and dark themes driven by `prefers-color-scheme` with a manual override in Project settings ("Appearance"); `applyTheme()` runs at boot and on system change. CodeMirror editors follow the active theme.
- **Surfaces:** Panel/drawer + modal architecture; a dismiss layer closes any open drawer; toasts confirm side-effect actions ("Imported …", "Motion saved").
- **Layout math:** The stage is an aspect-correct frame sized from project width/height; layer sizes use container query height units (`cqh`) so the preview scales exactly with the frame.

## 2. Shell layout

```text
+--------------------------------------------------------------------------+
| Topbar: brand | project ▾ | save state | undo redo   search ⌘K history   |
|         renders (live %) | AI Assist | Export                             |
+------+-------------------------------------------------------------------+
| Nav  |  Stage (preview)                              | Inspector drawer   |
| rail |                                               | (contextual)       |
| 7    +-----------------------------------------------+                    |
| panels  Timeline: toolbar / ruler / scene blocks / audio rows            |
+------+-------------------------------------------------------------------+
```

- **Topbar:** brand button opens the Project Library; project name opens it too; save state shows Saved (CloudCheck) / Saving… (spinner) / Unsaved (CloudOff + inline retry banner on failure).
- **Nav rail (left):** Scenes, Media, Text, Styles, Characters, Motion, Audio, then Code (opens Motion Lab), then Settings and Help (tour). Active panel highlights; clicking opens it as a drawer overlaying the stage edge.
- **Responsive:** below 761 px a mobile bar offers "panel ⇄ Inspector" toggles; drawers become full overlays; the tour auto-closes on first panel open.
- **Drawer system:** three drawer targets — left panel, right inspector, bottom none; Escape closes the drawer and clears selection.

## 3. Panels (left rail)

| Panel | Contents and interactions |
| --- | --- |
| **Scenes** | Scene cards with "go to scene" buttons, drag-to-reorder, row menu (duplicate, save as template, delete), scene template popover (place a saved template, delete templates), Add scene button |
| **Media** | Asset grid with search; upload via picker; asset details header (name, source, license, prompt fields, editable metadata via `PUT /api/assets`); "Use" places the asset in the current scene; missing files flagged; "Save character" promotes media to the character library; audio assets can spawn a new cue |
| **Text** | Quick text layer creation and list of current text layers |
| **Styles** | Style cards; editor with name, solid background, typography, palette color pickers; apply-to-scene button; duplicate; delete; per-style AI Assist and edit-data shortcuts |
| **Characters** | Character cards with "Place" (inserts a linked copy with `origin`), duplicate, delete, AI Assist, edit data |
| **Motion** | Two groups — Animations and Effects; preset editor: name, target layer, intensity, easing, duration, delay, loop; keyframe editor (time/x/y/scale/rotation/opacity with ordering constraints); duplicate; delete; JSON edit and AI Assist shortcuts |
| **Audio** | Cue list: name, type (music/voice/sound), attach-to (project or scene), start/trim/duration/volume/fade, loop, mute, solo-in-preview; uploads; **Narration** section: "Use Windows speech", voice select, per-scene script, "Show captions", scene caption field |

Every panel row has a "⋯" options menu; every editable entity offers **AI Assist** and **Edit JSON/data** so code/data paths are never hidden.

## 4. Stage

- **Backdrop:** color or cover image; camera transform applied live (Push in/Pull out zoom 1→1.12, Pan ±5 % translate).
- **Transitions previewed:** Fade (in from black over `min(0.5, duration/2)`), Wipe (left-to-right reveal), Cut.
- **Layers:** text rendered natively, images as `<img>`, video as a synced `<video>` (currentTime matched to the timeline within 35 ms paused / 180 ms playing), code layers as canvas drawings from `/api/frames` batches, code effects as overlay canvases.
- **Direct manipulation:** click selects (outline shown), drag moves (x/y updated in percent, one undo batch); Escape or background click deselects.
- **Captions:** live caption overlay when project captions are on and the scene has caption text.
- **Toolbar:** safe-area guides toggle, fullscreen, previous/next scene, play/pause (Space), loop toggle, mute toggle.
- **Status:** "Preparing preview…" or the code error renders inline without clearing the last valid frame.

## 5. Timeline

- **Toolbar:** split at playhead (scissors), duplicate scene, delete scene, snap toggle (magnet — snaps to scene edges and markers), marker toggle (flag), zoom out/in (1–6×), zoom slider, fit.
- **Ruler:** click/drag scrubs the playhead; markers appear as clickable flags ("Go to marker N").
- **Scene blocks:** width = duration × zoom; transition chip; click selects and seeks; right edge drag trims duration; split copies scene-local animation timing and restarts it; attached audio cues keep their original absolute start.
- **Audio rows:** one per cue with waveform (`Wave` component), seek-on-click, mute toggle, solo button when multiple cues exist.
- **Playback:** Space toggles play; arrow keys step a frame (Shift = 1 s); playback is a requestAnimationFrame clock with optional loop; reaching the end stops unless looping.

## 6. Inspector (right)

Two contextual modes:

- **Scene inspector:** "Scene NN" header with Save-as-template; Name, Duration; Appearance (art style select, background color/image popover); Motion (camera, transition); Scene prompt (textarea + AI Assist shortcut).
- **Layer inspector:** Layers list with add menu (per type), visibility, raise/lower, duplicate, JSON edit, delete; Layer properties: name, text content (text layers), font, size, color, position x/y, rotation, opacity, hidden, animation/effect preset selects with "Edit preset JSON" deep links.

An "Edit JSON" button opens the Data workspace for the current scope from both modes.

## 7. Motion Lab (code authoring)

Full-screen modal opened from the Code rail button or any entity's code shortcut. One instance, eight kinds: Whole video, Scene, Graphic layer, Character, Animation (motion preset), Effect, Art style, Audio cue.

- **Tabs:** Python (CodeMirror + python), JSON (CodeMirror + json; edits the entity including `code`), Prompt (read-only generated prompt + instruction box).
- **Left column:** Load starter (per-kind template), Copy format, Reset, editor.
- **Right column:** Name; preview layer selector for motion/effect; live player (scrub range, play/pause, fullscreen, scene jump buttons for whole-video mode, audio players for code cues); status line ("Starter preview / Saved version / Validated preview"); character placement checkbox; "remove existing visual layers on apply" checkbox for video/scene code.
- **Actions:** Validate & preview (runs schema validation + `POST /api/frames` or `POST /api/score`; refreshes the player), Review changes (structured diff vs. saved version), Apply/Create (writes the entity into the project; whole-video mode creates a new project instead). Uncommitted edits confirm before discard.

## 8. AI Assist and Data workspace

Modal with two modes:

- **Prompt mode:** Editing scope selector (whole video, scenes, layers, styles, characters, presets, audio, templates); "Ask for" format (Structured patch / Complete JSON / Media prompt); instructions textarea; context checkboxes (Selection, Format, Style, Timing, Scene, Audio, Full project) with a privacy tip; Generate prompt; portable prompt area with Copy and "Paste response →" (jumps to Data mode).
- **Data mode (JSON):** CodeMirror JSON of the selected scope; toolbar: Copy project, Copy scope, Copy selection, Paste, Import file, Format, Reset; **Validate & preview** parses (stripping code fences), merges, diffs field-by-field, validates the whole patched project server-side, and reports "N changes ready to review" plus warnings; the diff list lets each change be included/excluded; Before/After previews render live for the affected scene; Apply commits with an undo notice.
- Guards: switching scope or closing with uncommitted edits asks for confirmation; selected IDs cannot be changed; unknown fields are rejected with named errors.

## 9. Dialogs

| Dialog | Behavior |
| --- | --- |
| **Project library** | List with search and style filter; create blank project (name + format), duplicate (with content or blank), open, per-project metadata |
| **Project settings** | Name, tags (comma separated), appearance theme, resolution, frame rate; link to version history |
| **Version history** | Create named snapshot; list with timestamps and restore; restore replaces the working project (undoable in-session) |
| **Export** | Render range (whole video / current scene), resolution, fps, "Burn in captions and export SRT"; submit queues a job and opens the Render library |
| **Render library** | Search, status filter; per job: progress bar, ETA, message, cancel (queued/running), retry (failed), watch (inline player), download per file, "Compare render inputs" (side-by-side project JSON) |
| **Command palette (Ctrl+K)** | Fuzzy search over commands, panels, and scenes; Enter executes |
| **Confirm modal** | Generic message/action pair used for destructive or discarding operations |

## 10. Feedback and states

- **Toasts:** import success, motion saved, applied-change counts, errors.
- **Save state machine:** Saved → Saving… → Saved, or Unsaved with inline "Save failed · retry" alert banner (`role="alert"`).
- **Renders button:** shows live percentage of the first active job; else "Renders".
- **Empty states:** first launch shows a branded loader ("Opening local projects…") with reconnect on failure; panels keep usable zero-state hints; the 4-step onboarding tour covers scenes, canvas editing, timing, and export, replayable from Help.
- **Loading/error patterns:** code preview keeps last valid frame with an inline status; validation errors render under the editor with the failing line/field named.

## 11. Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Space | Play/pause (canvas or timeline) |
| ← / → | Step one frame; Shift+←/→ steps one second |
| Ctrl+K | Command palette |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo (outside text fields) |
| Ctrl+S | Save now |
| Escape | Close dialog / clear selection / close drawer |

Text fields, dialogs, and the confirm modal suppress all of the above except Ctrl+S.

## 12. Accessibility notes (current state)

Implemented: aria-labels on all icon buttons, tooltips, `role="alert"` on error regions, keyboard shortcuts, non-color status signals, focusable dialogs and drawers.
Open gaps (tracked in `IMPROVEMENTS.md`): no documented focus-trap behavior, no screen-reader audit, no reduced-motion handling for preview playback, shortcut list only in README, English-only strings not externalized for i18n.
