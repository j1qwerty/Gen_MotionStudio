our app is on api and web folder , web2 is my stale version so ignore web2 
the api works and ive tested with tests also
References: https://github.com/heygen-com/hyperframes
https://github.com/remotion-dev/remotion
ANALYSE THESE TWO REPO AND FIRST
THEN TELL ME WHAT MUDLUES CAN BE TAKEN FROM THESE FOR OUR APP, LIST ALL AND THEIR PURPOSE IN A TABLE AND MD FILE IN REFERENCE FOLDER 
THEN ILL TELL WHAT WE NEED THEN
 LETS COPY THESE TWO INTO OUR LOCAL REFERENCES FOLDERS OWN ALL RELEVANT STUFF 
WE WILL INTEGRATE ALL THOSE INTO OUR OWN APP INSTEAD OF OUR OWN HALF BAKED APP AS THESE PROJECTS ARE MAINTAINED AND TESTED BY THOUSANDS OF PEOPLE 


the thing the UI, it sucks completely 
we need to create the new UI from scratch after understanding the requirements from reading relevant files , most important file is docs/studio-prompt.md i used this to create the app

 use pnpm to install etc

make sure to focus on MOTION GRAPHICS USING CODE MODE AS ITS THE CORE OF APP AND WE WILL USE THIS MOTION GRAPHICS CODE FOR GENERATING ALL VISUAL ELEMENTS LIKE ANIMATIONS CHARACTERS SCENES BG EFFECTS ETC 

MAKE SURE WE CAN PREVIEW ALL THINGS IN THIS MODE ALSO 
FOR EACH THINGS IT HAS ITS OWN TAB WHICH HAS COMLETE UI FOR IT , LIKE FOR CHARACTERS WHEN WE OPEN THE CHARACTER TAB THE WHOLE UI IS RELATED TO CHARACTER LIKE SEE ALL CHARACTERS ,  CREATING EDITING CHARACTER , BOTH USING AI, CODEX,ANTIGRAVITY OR OPENCODE CLI, OR API KEY IN AI ASSISTED MODE
OR WITH CODE AND SEE PREVIEW AND EDIT CODE AND SAVE ETC 
ALSO SHOWS PROMPT WITH ALL THINGS SELECTED ETC AND EDIT PROMPT ALSO ETC
COMPREHENSIVE APP SO THESE FEATURES WORK FOR ALL TABS FOR ALL ELEMENTS

BY DEFAULT OPEN THE STUDIO PAGE WHERE WE CAN INSERT ALL KINDS OF THINGS AND EDIT ETC LIKE VIDEO EDITING SOFTWARE , BUT HERE THE ELEMENTS ARE CODE FORMATS , ETC 
WE ALSO HAVE THE AUTOMATED MODE AND WHOLE VIDEO AUTOMATION MODE , AND FOR EACH PAGE ALSO FOR SPECIFIC ELEMENTS 

UNDERSTAND FULL PICTURE THEN CREATE THE UI 

# MotionStudio — studio-prompt.md

**Type:** Software Requirements Specification (SRS) and Prompt Guide.
**Status:** Authoritative planning document for the next major update of MotionStudio. Nothing in this document has been built yet; it defines what must be built and the exact rules the app and its prompts follow.
**Scope:** Updates the existing app in the `MotionStudio` folder (current repository). The implemented baseline is described in `docs/PRODUCT-SPEC.md` and is retained — this document extends it, it does not replace it.
**Companion documents (all relevant, all in `docs/`):** `PRODUCT-SPEC.md` (implemented baseline), `FEATURES.md` (feature inventory), `UI-SPEC.md` (current workspace), `IMPROVEMENTS.md` (improvement backlog), `my_instructions.md` (original proposal + phase instructions), `exmple_motion_code.md` (reference motion code). Root docs: `README.md`, `API.md`, `CONTRACT.md`.

---

## 1. Document purpose

This document is the single source of truth for the updated MotionStudio app. It serves two roles:

1. **SRS** — complete requirements for the app update: modes, projects, libraries, elements, prompt system, AI integration, CLI, and phased delivery.
2. **Prompt guide** — the exact specification of how the app builds, stores, versions, and exports prompts for every element, and the code contract those prompts must produce.

Rules for anyone (human or AI agent) building from this document:

- Read `docs/PRODUCT-SPEC.md` first to understand what is already implemented. Do not rebuild what exists; extend it.
- Follow the phased delivery plan in section 15. Build Phase 1 first, then stop for review. Every phase ends with an explicit user check.
- Every requirement here is mandatory unless marked **(optional)** or **(later phase)**.
- Anything added during development that improves the product should be proposed and, if accepted, recorded back into this document (section 16 is the living list of additions discovered during analysis).

---

## 2. Product definition

MotionStudio is a local-first motion graphics studio for Windows (web UI + local Python API) in which a user can create complete animated videos:

- **visually** (panels, timeline, inspector — the current app),
- **entirely with code** (sandboxed Python motion-graphics programs — the current Motion Lab engine, expanded), or
- **through prompts** (a prompt for every element; take it to any AI tool, or later use built-in LLM providers, and bring the result back through validate → preview → diff → apply).

The update adds: three user modes, a project/library split, prompt+code dual representation for every element, element versioning, a large set of built-in starter assets, per-scene dialogue, LLM provider integration, a generation CLI, and support for external coding-agent CLIs.

**Unchanged core principles (from the baseline):** local-first (loopback only, no cloud required), visual and code editing as peers, one project model shared by UI/API/CLI/renderer/AI results, preview everywhere, reversible edits (autosave, undo, snapshots, diffs), sandboxed user code with hard resource limits, actionable errors.

---

## 3. User modes (topbar tabs)

**REQ MODE-1** — The topbar gains mode tabs. Switching modes changes the workspace, never the project data. The active mode is persisted per project (reopening a project restores its mode).

| Mode | Purpose | Contents |
| --- | --- | --- |
| **Code motion graphics mode** | Create everything with motion code | Code-first editing for every element: art styles, palettes, characters, scenes, animations, effects, sounds, dialogues. Every element is created, edited, duplicated, versioned, and deleted through code (with live preview). Visual pickers exist only to select/combine elements, not to author them. |
| **Mixed mode** | The current editor, extended | Everything the app has today (stage, timeline, panels, inspector, Motion Lab, AI Assist) plus the new element library, prompts, and versioning. This is the default mode. |
| **Video mode** | Prompt-builder only | A streamlined builder: select art style, characters, effects, animations, scenes, dialogue — no canvas editing. The output is the assembled **master prompt** (and per-element prompts) to hand to an external motion-graphics/AI tool. Renders previews of selections where possible, but authoring is selection + prompt only. |

**REQ MODE-2** — In code mode, ALL elements are editable with code (see section 5).
**REQ MODE-3** — In video mode, hide code editors; show prompt builders, selection UI, and previews only.
**REQ MODE-4** — Mode tabs must not break the current mixed-mode workflow; the existing UI ships inside the Mixed tab unchanged in structure.

---

## 4. Projects and libraries

**REQ PROJ-1** — Everything the user works on is organized under **projects** (current behavior retained): scenes, styles, characters, presets, media, audio, dialogue, renders, snapshots, and prompts. Multiple projects can exist side by side; the Project Library manages them.

**REQ LIB-1** — **Libraries are separate from projects.** A library is a global, app-level collection of elements:

- **Reference elements** — the built-in starter assets shipped with the app (section 10).
- **User elements** — elements the user saves/creates directly in a library, or saves into a library from a project ("Save to library" action on every element).

**REQ LIB-2** — Library elements are usable in any project. Placing a library element into a project creates a linked copy (current `origin`-link behavior for characters, generalized to all element kinds); edits made in a project stay project-local unless promoted back to the library ("Update library element" / "Save as new version").
**REQ LIB-3** — Every element in a library and in a project shows: preview, name, kind, tags, its **prompt** (section 7), its **code** (section 8), its version list, and its provenance (what prompt/code generated it, source tool, date).
**REQ LIB-4** — Library categories: Art styles, Color palettes, Characters, Animations (motion presets), Effects, Scenes (templates), Sounds (music/SFX), Dialogue scripts, Code snippets.

---

## 5. Element model — prompt + code for everything

### 5.1 Element kinds

| Element | Carries |
| --- | --- |
| **Project** | name, format, fps, duration budget, master prompt, project-level code |
| **Art style** | description, palette, typography, motion language, do/don't guidance, preview image or code-drawn preview, style code |
| **Color palette** | named colors, source description, generator settings; palettes are add/edit/generate-able |
| **Character** | name, description, tags, art (code-drawn and/or image source), anchor points, compatible animations, character code |
| **Scene** | duration, background, style reference (one **or multiple** styles per scene), layers, camera, transition, scene prompt, scene code, dialogue lines |
| **Animation (motion preset)** | kind, duration, delay, easing, loop, intensity, keyframes, or `animate()` code |
| **Effect** | kind + parameters, or effect code |
| **Sound** | source file and/or `score()` code, prompt fields, kind (music/voice/SFX) |
| **Dialogue** | per-scene spoken lines: text, voice direction, timing; created, edited, or generated (section 11) |

### 5.2 Dual representation rules

**REQ ELEM-1** — Every element, everywhere in the app, has **both a prompt and code** (and its structured JSON). The prompt is regenerated automatically whenever the element or its selections change ("every step, every element can have both a prompt and also code so for everything prompt gets updated based on selections").
**REQ ELEM-2** — Every element is **editable by code** in code and mixed modes: edit, delete, save. Editing an existing element and saving produces a **new version** of that element (versions are kept, comparable, restorable — extends the current revision-snapshot system to elements).
**REQ ELEM-3** — **Reference code**: for every element type there is a one-click-copy reference example (from the built-in assets) so any external agent can be given the format and structure. Button label: **Copy reference code**. Same for prompts: **Copy prompt**.
**REQ ELEM-4** — Preview is available for **every element** in the library, in panels, in dialogs, on the timeline, and in code editors — individually and in composition (current stage/timeline behavior retained and extended to library browsing).
**REQ ELEM-5** — Elements show both representation types when both exist, e.g. an image-based character AND its code-drawn equivalent ("show both types like image etc / code motion type"). A character may have image art, code art, or both; the UI labels which.
**REQ ELEM-6** — Versioning: every element keeps a version history (name, date, prompt used, code). "Modify to create versions of elements and save those" is a first-class action: **Save as new version**.

---

## 6. Art styles, palettes, characters per scene

**REQ STYLE-1** — In code/mixed mode the user can select art styles, color palettes (add, edit, or **generate** a palette), characters, and scenes from the libraries.
**REQ STYLE-2** — Each scene can use a different art style, and a scene may combine **multiple** styles (primary + secondary; the scene prompt lists all selected styles with their guidance).
**REQ STYLE-3** — Animations and effects are selected on the timeline (per layer/clip, as today) and appear in both the scene prompt and the master prompt.
**REQ STYLE-4** — Everything previewable separately (single element preview) and inside the timeline (composed preview) — current stage/timeline behavior retained.

---

## 7. Prompt system (prompt guide)

This section is the normative specification of every prompt the app produces.

### 7.1 Prompt kinds

| Prompt | Built from | Copy action |
| --- | --- | --- |
| **Master video prompt** | Project settings + story + all scene selections (styles, palettes, characters, animations, effects, audio, dialogue) + timing + format | Copy in topbar / Video mode |
| **Scene prompt** | Scene selections, timing, dialogue, transitions, existing scene code | Copy in scene inspector / Motion Lab |
| **Element prompts** (character, style, palette, animation, effect, sound, dialogue) | Element definition, its code, its context (project/scene/style where used) | Copy on every element row |
| **Media prompts** | For external image/audio/video generation tools (asset prompt fields) | Copy in Media panel (exists today; keep) |

### 7.2 Prompt anatomy (normative template)

Every generated prompt contains, in order:

1. **Role** — "You are a motion graphics programmer working with the MotionStudio code engine."
2. **Task** — the element kind and whether this is create / revise / extend, plus the user's instructions.
3. **Code contract** — entry point, `api` surface, canvas space, sandbox limits, determinism rule (see section 8). Included automatically so any tool can produce valid code without seeing the app.
4. **Context** — selected project/scene/style/palette/character/timing/audio facts. Only what the user opted in (current AI Assist context checkboxes, kept).
5. **Existing code** — when revising: the current element code, marked as the source to modify.
6. **Output rules** — output Python code only (or JSON for structured patches), no prose outside code blocks, respect limits.

**REQ PROMPT-1** — Prompts are plain, portable text (Markdown + fenced code), no app-specific markup, usable in any chat/agent tool.
**REQ PROMPT-2** — Prompts regenerate automatically on selection changes; the prompt panel shows a "prompt changed" indicator when out of date.
**REQ PROMPT-3** — The master prompt in Video mode is assembled live and shown as a reviewable document before copying.
**REQ PROMPT-4** — Every asset created in the app stores the **detailed prompt that generated it and the final code** (visible in the library) — mandatory for all built-in assets and for anything generated through the app.

### 7.3 Round-trip workflow (existing pattern, retained and extended)

Select scope → generate/copy prompt → use any AI tool (or, from Phase 3, an in-app provider) → paste/import result (code or JSON) → **Validate** (schema, syntax, asset paths, limits) → **Preview** (live, before/after) → field **diff** → apply all or selected changes → undo available. A response for one element must never silently change other elements or project settings.

---

## 8. Code contract (motion-graphics code)

The engine is the existing sandboxed Python subset (`api/program.py`, `api/draw.py`), extended as specified here. Reference implementation style: `docs/exmple_motion_code.md`.

### 8.1 Entry points

```python
def draw(canvas, t, progress, scene, api): ...    # paint a frame (1280x720 space)
def animate(t, progress, scene): ...              # return {x, y, rotation, scale, opacity}
def score(cue, api): ...                          # api.note(start, duration, hz, volume)
```

- `t` = scene-local seconds; `progress` = normalized 0..1; `scene` carries name, duration, index, total, style(s), palette, voice, caption, prompt context.
- `draw` covers whole video, scene, style background, and layer programs; `animate` powers code motion presets; `score` powers procedural audio (current behavior, kept).

### 8.2 Drawing API (current surface, keep; additions marked)

`clear`, `rect`, `box` (rounded), `paper` (rotated card with shadow), `circle`, `line`, `polygon`, `text` (align, bold), `save/restore/translate/rotate/scale`, `note` (audio).

**ADD-1 `api.image(src, x, y, w, h, ...)`** — draw registered media (`/art/`, `/media/`) inside code programs; resolves in the worker, cached. This is the top engine gap (code scenes cannot composite media today).
**ADD-2 gradient/stroke ops** — `box`/`circle` gain optional stroke and two-stop gradient fills, matching the same upgrade in visual layers.
**ADD-3 `api.frame(src, t)`** (later phase) — sample a video frame as a bitmap op.

### 8.3 Reference motion language (from `exmple_motion_code.md`)

The reference code defines the house style for all built-in assets and reference examples; ship these helpers as a documented, importable-by-convention preamble (agents copy them into programs; they are pure functions within the sandbox):

- Easing: `cubic_bezier(t, p1x, p1y, p2x, p2y)`, `ease_out`, `ease_in_out`, `ease_drawer` (Emil-Kowalski-style curves)
- Motion: `spring_pop(t, damping, freq)` (damped spring), `window(progress, start, duration)` (timing windows), `exit_tuck(progress, start)` (exit choreography)
- Stagger patterns for lists/grids; `clamp`, `lerp` utilities
- Component pattern: reusable `def draw_<thing>(api, x, y, t, p)` helpers (paper_card, tape, pill, stage backdrop, header, characters)
- Character pattern: characters drawn from primitives with live details (blinking via `is_blinking(t)`), enter/exit driven by `enter_p`
- Scene dispatch: one `draw()` switching on `scene["index"]` across 8 scenes, shared palette dict `P`

**REQ CODE-1** — Built-in assets and reference code must follow this motion language so generated code has one consistent quality bar.
**REQ CODE-2** — Sandbox limits are unchanged and enforced: AST whitelist (`import math` only), subprocess isolation, 7 s batch timeout, ≤1,500 ops/frame, ≤1,500 notes, 64 KB source, 12 MB output. User code never runs in the API process.

---

## 9. Dialogues

**REQ DLG-1** — Per scene, the user can **add, create, or generate** dialogue lines for the final video (text + voice direction + timing).
**REQ DLG-2** — Dialogue integrates with the existing narration/captions pipeline (Windows speech synthesis, burned-in captions, SRT) and with voice prompt fields (tone, pace, emotion — from the original proposal's voice builder).
**REQ DLG-3** — Dialogue lines appear in the scene prompt and master prompt; generated dialogue returns through the standard validate → preview → apply loop.
**REQ DLG-4** — From Phase 3, dialogue generation can use a configured LLM (per-stage model selection, section 12).

---

## 10. Built-in starter assets (Phase 2 deliverable)

High-quality in-app starter elements, created by the app team (AI-assisted), shipped in the library. **Every asset ships with its detailed generation prompt and its final code visible in the library** (REQ PROMPT-4).

| Asset | Count | Notes |
| --- | --- | --- |
| Art styles | 40 | Distinct, well-differentiated (palette, typography, motion language, do/don't guidance, code-drawn preview) |
| Characters — male | 10 | Code-drawn (reference pattern), with image-equivalents where possible |
| Characters — female | 10 | Same |
| Characters — fictional | 10 | Same |
| Characters — novel cute creatures | 10 | "Creatures never seen before" — creative, code-drawn, animated idle details |
| Effects | 20 | Extends Shadow/Glow/Blur/Grayscale with code effects (particles, outlines, grain, color grading, etc. as the renderer supports) |
| Animations | 20 | Enter/exit/move/scale/rotate/fade/bounce/blink/talk/gesture/camera presets, keyframed and code versions |
| Background sounds & SFX | set | Generate in-app via `score()` programs where possible (procedural music engine exists); for what cannot be synthesized, ship **detailed per-sound generation prompts** so the user can generate externally and import |
| Palettes | ≥20 | Named, tagged, and a palette generator (from image, from mood description, from style) |

**REQ ASSET-1** — All assets preview individually in the library and are droppable into projects (linked copies).
**REQ ASSET-2** — All assets are code-editable and versioned like any element.

---

## 11. AI provider integration (Phase 3)

**REQ AI-1** — API support for LLMs: **ChatGPT-compatible endpoints**, bring-your-own-key (keys stored locally, never shipped, never logged).
**REQ AI-2** — Multiple providers configurable simultaneously (OpenAI-compatible, Anthropic-compatible, local servers such as Ollama/LM Studio, custom base URLs).
**REQ AI-3** — Model management: fetch latest models from a provider (auto-added to the list), manual model entry, model search.
**REQ AI-4** — **Starred/favorite models** pinned to the top of every model list.
**REQ AI-5** — **Per-stage model selection**: every stage of the app (character create/edit, scene, animation, effect, style, palette, dialogue, sound, full-video generation, patch/apply review, etc.) can select a different provider/model, with a **default model** settable per stage and a global default.
**REQ AI-6** — Provider settings UI: providers list, keys, base URLs, connection test, model refresh; configuration stored locally.
**REQ AI-7** — All AI results pass through the existing validate → preview → diff → apply loop. Nothing is applied silently. Round trips remain reversible.
**REQ AI-8** — Reference implementations for provider/model configuration UX: study open-source projects **opencode** and **t3code** (how providers, BYO keys, model lists, and external CLI connections are configured). Research before implementing.
**REQ AI-9** — AI stays optional: the whole app works with zero providers configured (prompts are copyable, as today).

---

## 12. CLI development (Phase 4)

**REQ CLI-1** — Extend the existing `python -m api.cli` into a full generation CLI: commands to generate **any stage of any element** and whole projects — full project flow to final video in one go (all inputs provided) or step by step (interactive inputs).
**REQ CLI-2** — CLI outputs report generated locations, names, and **preview links**.
**REQ CLI-3** — A new **standalone preview component/route** (lightweight, no full app) that can preview any element kind (scene, character, animation, effect, sound, full video) — used by CLI output links and shareable locally.
**REQ CLI-4** — CLI reuses the same API and project model (never touches SQLite directly) — current architecture rule, kept.
**REQ CLI-5** — Commands cover: project create/open, element generate (per kind, with prompt or direct generation), apply/patch with diff, render, status, bundle export/import — superset of today's 18 commands.

---

## 13. External CLI tools support (Phase 5)

**REQ EXT-1** — Support installed coding-agent CLIs on the user's PC — **opencode, codex, anti-gravity, claude code, and similar** — as an alternative to API providers everywhere the app uses AI.
**REQ EXT-2** — Settings page: configure each tool's location/path and related options; test invocation.
**REQ EXT-3** — Wherever the app would call an AI API, the user may instead route the request through a configured external CLI tool (prompt in → result out → same validate/preview/diff/apply loop).
**REQ EXT-4** — Robust model selection for external tools too (list/fetch models where the tool supports it, per-stage defaults as in REQ AI-5).
**REQ EXT-5** — Reference implementation: **t3code** on GitHub (how it connects CLI tools like codex, opencode, anti-gravity, claude code). Research before implementing.

---

## 14. Baseline retained (must not regress)

Everything implemented today stays (see `docs/PRODUCT-SPEC.md` for the full list): visual editor (stage, timeline, inspector, 7 panels), motion presets and effects, sandboxed code engine + Motion Lab, AI Assist local prompt builder + JSON patch review, media import, audio cues + procedural scores + Windows narration + captions, FFmpeg export with encoder fallback and job lifecycle, project CRUD/autosave/undo/snapshots/bundles/legacy import, CLI (18 commands), seeded demo project. New features layer on top; existing project data must remain loadable (schema migration hook required before any model change — see ADD-9).

---

## 15. Phased delivery plan (binding)

| Phase | Content | Gate |
| --- | --- | --- |
| **1** | The updated app: modes, projects/libraries split, element model with prompt+code+versions, prompt system, palette generator, dialogue add/create (manual + prompt), reference-code copy buttons, `api.image` engine addition | Build Phase 1 → **user checks the app** → then ask for the next phase |
| **2** | All built-in assets: 40 styles, 40 characters, 20 effects, 20 animations, sounds/SFX (procedural + prompts), palettes — each with stored prompt + code | User check |
| **3** | LLM API support (section 11): BYO key, ChatGPT-compatible endpoints, providers, model manager, starred models, per-stage defaults | User check | *(implemented: `api/ai.py`, `api/ai_store.py`, `api/generation.py`, `web/src/ai/*`, `tests/test_ai.py`)* |
| **4** | CLI (section 12) + standalone preview component | User check | *(implemented: `api/cli_ext.py`, `api/preview.py`, `web/preview.html` + `web/src/preview/`, `tests/test_cli.py`)* |
| **5** | External CLI tools support (section 13) | User check | *(implemented: `api/tools_store.py`, `api/external_tools.py`, `api/tools.py`, `web/src/ai/ToolsSettings.tsx`, `tests/test_tools.py`)* |

**Rule:** each phase is built and reviewed one at a time; always ask the user before starting the next phase.

---

## 16. Additional requirements discovered during analysis

Items identified from the docs and current-app gaps that belong in the app (integrated into the plan; tracked here). Priority: P0 first, then P1, P2.

**Foundations (P0)**
- **ADD-9 Schema migration hook** — `version: 1` is pinned with no migration path; element versioning and new fields require a versioned migration registry before any model change.
- **ADD-10 Configurable runtime paths** — FFmpeg path, font paths, narration path are hardcoded Windows absolute paths; move to settings/env with auto-discovery. Required before any cross-platform ambition.
- **ADD-11 CI** — GitHub Actions for the existing test suite, frontend build, schema round-trip.

**Editor (P1)**
- **ADD-12 Layer tracks on the timeline** — per-layer rows showing spans and animation timing (read-only first).
- **ADD-13 Multi-select + align/distribute** on the stage; snapping to centers/thirds/edges with guide lines.
- **ADD-14 Gradients, strokes, corner radius** for visual shapes (pairs with ADD-2).
- **ADD-15 Bezier easing picker** for presets — the reference code already standardizes cubic-bezier curves; expose them in the preset UI (new easing kind `bezier` with control points).
- **ADD-16 Rich text basics** — multi-line, line spacing, per-run styling; browser/Skia parity tests.
- **ADD-17 Code snippet library** — save named `draw`/`animate`/`score` fragments in the library (extends LIB-4).
- **ADD-18 Linter hints in code editors** — AST-whitelist violations shown while typing.
- **ADD-19 Preview quality toggle** — fast (scrub) vs accurate modes for scripted scenes.

**Engine/export (P1/P2)**
- **ADD-20 Output presets & quality controls** — CRF/bitrate, Draft/Standard/High, filename/location.
- **ADD-21 WebM (VP9) + transparent variants; GIF for scenes** (P2).
- **ADD-22 Batch render queue UI** (the CLI can already drive renders).
- **ADD-23 Render worker pool** — more than one render at a time; priority for scene previews.

**Prompt/AI adjacent (P1/P2)**
- **ADD-24 Prompt library & versioning** — persist and reuse prompts per project and in the library; diff prompt versions.
- **ADD-25 Consistency checks** — character/style drift, missing dialogue, timing clashes, clipped audio (from the original proposal's checklist).
- **ADD-26 Asset provenance view** — one panel showing prompt, source tool, code, edits, license for any asset (extends REQ PROMPT-4).
- **ADD-27 Brand kits** — reusable logo, fonts, palettes, lower thirds, intros/outros, voice identity.
- **ADD-28 Batch variants** — render multiple aspect ratios/languages/hooks from one project.
- **ADD-29 Template packs** — import/export template bundles with licensing metadata.

**Workflow (P2/P3)**
- **ADD-30 Font management** — user fonts folder, per-project registration, bundle inclusion.
- **ADD-31 Multilingual text/captions** — parity test scenes, per-layer language tags, localization tracks.
- **ADD-32 Review mode** — pin comments to scenes/timecodes, approval status.
- **ADD-33 Project dashboard stats** — duration, scenes, assets, last render, warnings in the Project Library.
- **ADD-34 Labeled markers** — `{time, label, color}` markers; chapter metadata export.
- **ADD-35 Effect stacks** — ordered multiple effects per layer.
- **ADD-36 Tab-lock guard** — Web Locks API guard against the "one tab per project" data-loss footgun.
- **ADD-37 Proxy media** — proxies for 4K uploads; originals at render.
- **ADD-38 Time-warp per scene** — speed curves mapping wall time to scene time.
- **ADD-39 In-app help page + example gallery** — help generated from the docs; 2–3 extra example projects (one per code kind).
- **ADD-40 Accessibility pass** — focus trap, screen-reader audit, reduced-motion handling, full shortcut sheet in the command palette.

---

## 17. Open questions

1. Do the three modes share one project schema, or does Video mode produce a distinct "prompt project" type? (Assumed: same schema, mode is a view.)
2. How are multiple art styles per scene resolved when they conflict (palette merge rules)?
3. Built-in asset licensing/attribution if any image assets are AI-generated externally (ASSUME: store source + prompt; keep everything else in-app/procedural).
4. Should `api.frame` (video sampling in code) land in Phase 1's `api.image` work or later? (Assumed later.)
5. Key storage format for provider API keys (OS keychain vs local encrypted file)?

---

## Appendix A — Source documents

| File | Role |
| --- | --- |
| `docs/PRODUCT-SPEC.md` | Implemented baseline (authoritative for what exists) |
| `docs/FEATURES.md` | Feature inventory with implementation notes |
| `docs/UI-SPEC.md` | Current workspace layout and interactions |
| `docs/IMPROVEMENTS.md` | Prioritized improvement backlog (folded into section 16) |
| `docs/my_instructions.md` | Original product proposal + user's phase instructions |
| `docs/exmple_motion_code.md` | Reference motion-graphics code (motion language standard) |
| `README.md`, `API.md`, `CONTRACT.md` | Current app run/API/integration docs |

## Appendix B — All instructions given so far (verbatim)

### Instructions embedded in `docs/my_instructions.md` (user's appended notes, verbatim)

> but similarly we need everything created using motion graphics only with code and we can enter code for all things to create or edit , show both types like image etc / code motion type
>
> like we used this code to generate full video with this
>
> so we can enter these types of code for full or partial like for character and scene and animations, effects for each
> and aslo button that shows prompt or json or code format that we can copy to generate any of those like characters, animations, effecets etc
>
> Our current app has a lot of things implemented and some are partially implemented,
> The current app is both motion code based graphics and other kinds of graphics for all like characters, effects , animations, etc
>
> Now we need to update our app with lots of things
> 1. Modes on topbar like tabs where we can switch between modes, modes : code based graphics mode, current mixed version, 3rd for video mode(video mode will only have things related using characters , effects animations etc artstyle basically it's a prompt builder)
> 2. In the motion graphics mode we can select various things like art style, colour palette, add edit or generate colour palette, characters, scenes, for each scene we can select different art style or select multiple for a scene, and select animations effects on timeline, can preview also everything seperately and inside timeline also
> 3. For everything we will have a prompt which is created based on all the selections and things like character, style, animations, effects etc , this is such that we can give any other AI tool the prompt and get back the motion graphic code for whole thing, while for each there is also option to edit code for each element like code for character, animations, scene etc, we can edit delete and save all those, to create new ones or edit existing, also on existing we can modify to create versions of elements and save those also, every step, every element can have both a prompt and also code so for everything prompt gets updated based on selections etc
> 4. There will also be reference code for all types of elements which we can copy with a click so we can give it to another agent for reference to understand the format and structure of the code
> 5. We work on projects, each project follows full flow, i mean everything we are working on can be organised under projects so we can work on multiple projects
> 6. Libraries are different than projects, libraries contains all the reference elements, and our own elements that we save or create on library or created and saved during projects.
> 7. it's your job to create high quality assets for each element as starter elements of inbuilt elements that come with app.
> Create following high quality assets:
> A. 40 different art styles.
>  B. 10 male characters and 10 female characters, 10 fictional characters, 10 cute New kinds of characters be creative like these are creatures never seen before
> C. 20 kinds of effects
> D. 20 kinds of animations
> E. Bg sounds and effects (If you can generate yourself do it, otherwise I'll provide a tool for it later) if you can create then create, if not then add prompts detailed for each so i will generate those.
>
> 8.There will also be option to add, create, generate dialogues for final video for each scene.
>
>
> Phase wise development: phase 1 create the app
> Phase 2 create all the assets including music, art style, characters, animations, effects, sound effects etc
>
> Note (preview can be seen for all elements in library and every where else in the app)
> NOTE ALL ELEMENTS ARE EDITABLE WITH CODE ON MOTION GRAPHIC MODE
> ALSO FIRST SUGGEST ANY FEATURE I MISSED OR YOU COME ACROSS ANY FEATURE OR UI IMPROVEMENT THAT CAN BE ADDED DURING DEVELOPMENT PROCESS SO ADD THOSE
> NOTE: EVERYTHING YOU CREATE EVERY ASSET OF ANY KIND ALWAYS ADD THE DETAILED PROMPT FOR IT WHICH YOU USED TO GENERATE IT, ALSO ALL THE CODE FINAL, SO WE CAN SEE THOSE IN LIBRARY
>
> Phase 3: we create and add api support for LLM and support for chatgpt compatible end points where we can Bring our own key and save those, detailed model selector and option where we can fetch latest models for that provider and models are added automatically, we can add multiple providers, and we can face star models which show up on top of list and also option to manually add models and search models
>
> For each stage of our app we can select different provider or models, while also option in all model related settings where we can set a model as default for a particular stage
> Stage is like for character creation or edit we can select model or provider, for scene, for dialogue etc, for each element we can select different model or set default ones
>
> Add any missing this also
> For reference can check open source ai related projects like open code, t3code to understand how providers and models are configured
> Use luna subagent for research
>
> Phase 4 CLI development
> We develop our own cli which we can use will commands to generate any stage of any element, project, anything under projects all kinds of things
> All full project flow till final video generation in one go with all inputs, or step by step with inputs
> This cli will give generate locations names and links for preview, for this we might need to add new preview component in our app that can be used to preview all kinds of elements without opening full app
>
> Phase 5 we need add support for apps like opencode, codex, anti gravity, where instead of using API we can use installed CLI on users pc , in settings user will configure locations and other things related to those and they on app everywhere we use api we can also use these tools
>
> For these tools also proper model selection robust, for reference check t3code on github how it connects all kinds of other cli tools like codex,opencode, anti gravity, claude code etc
>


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



# my instructions 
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




>
THEN I CHECK THE APP AND THEN WE CONTINUE TO ALL OTHER PHASES
CREATE CODES RELATED TO BACKEND PROPERLY ORGANISED AND REORGANISE AND REFACTOR EXISTING CODE SUCH THAT ITS ON MODULES LIKE FOR PHASE 4 AND PHASE 5 SO THEY CAN BE REUSED

# IMPLEMENTATION INSTRUCTUINS
Task execution instructions
1. Track tasks
Before starting, create TASK_TRACKER.tmp.md in the working directory or an accessible temporary workspace. Resume an existing tracker for the same task. Never overwrite an unrelated tracker.

Copy these instructions to the top of the tracker.

List all tasks, requirements, constraints, priorities, dependencies and acceptance criteria.
Assign task IDs and statuses: Pending, In progress, Completed, Blocked, Verified.
Include implementation, review, testing, documentation and verification tasks as applicable.
Update the tracker immediately after each task, status change or discovery. Record changes, affected files, test results and blockers.
Read the tracker before each new task, after interruptions, context resets and agent handoffs.
Use a shared tracker when working with multiple agents.
2. Execute tasks
Inspect relevant code, documentation, dependencies, instructions and existing issues before making changes.
Preserve user changes and agreed requirements. Distinguish existing failures from new regressions.
Work in priority and dependency order. Complete, check and record each task before starting the next.
Add newly discovered required tasks to the tracker and execute them.
Continue until all in-scope tasks are verified or genuinely blocked.
Document blockers, attempt safe alternatives and continue independent tasks. Ask questions only when necessary.
Fix in-scope issues. Report unrelated improvements instead of expanding scope without approval.
Avoid unauthorized destructive actions, breaking changes, permission bypasses and secret exposure.
Follow project-specific instructions. Keep CI opt-in unless explicitly requested otherwise.
3. Record useful findings
Create or update USEFUL_FINDINGS.md whenever meaningful issues, risks or improvements are discovered, including:

Missing core features and workflow improvements.
UI/UX, accessibility, API, database and architecture improvements.
Bugs, security, privacy and data integrity issues.
Performance, scalability, reliability, maintainability and compatibility concerns.
Missing tests, documentation, backups, monitoring and deployment safeguards.
For each finding, record priority, location, evidence, impact, recommended solution and status (Fixed, Recommended, Blocked).

Distinguish confirmed issues from potential risks. Escalate serious risks promptly. Avoid unnecessary suggestions and never record secrets.

4. Verify everything again
After completing all tasks:

Reread the original requirements and tracker.
Revisit every task individually against its acceptance criteria.
Check for omissions, regressions, inconsistencies and unintended changes.
Run applicable functional, edge-case, integration, regression, build, lint, type, security, permission and UI checks. For non-code tasks, verify accuracy, completeness and consistency.
Add discovered issues to the tracker, fix them and repeat verification until all required checks pass or remaining blockers are documented.
Mark tasks Completed only after implementation and Verified only after successful checks. Never claim unperformed tests passed. Document failed or unavailable checks.

5. Final handoff
Report completed tasks, verification results, affected files, blockers, unresolved tasks, assumptions, decisions and useful findings. Include commit or PR references where applicable.

Link USEFUL_FINDINGS.md and highlight critical and high-priority findings. If there are no findings, state so without creating an empty file.

Retain the tracker until verification and handoff are complete. Do not commit it unless requested. Remove it only when no further work needs to resume and deletion is appropriate; otherwise retain it and report its location. Preserve the findings report.


