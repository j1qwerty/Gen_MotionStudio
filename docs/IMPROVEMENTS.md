# MotionStudio — Suggested New Features and Improvements

**Status:** New document (December 2026). Based on exploring the implemented app (commit `a8aa4fa`): what it does today, where the friction is, and what to build next. Items are grouped by theme and marked with a suggested priority: **P0** = do first, **P1** = high value soon, **P2** = worthwhile later, **P3** = exploratory. Each item notes the concrete gap it closes and, where useful, a sketch of the approach.

---

## A. Reliability and portability foundations (P0)

These unlock everything else and remove the biggest operational risks.

1. **Make runtime paths configurable.** The FFmpeg binary (`E:\programs\ffmpeg\...`), Windows font paths, and PowerShell narration path are hardcoded in `api/renderer.py` and `api/draw.py`. Add a small `settings.json` / environment-variable layer (e.g. `MOTIONSTUDIO_FFMPEG`, `MOTIONSTUDIO_FONTS`) with an auto-discovery fallback (`ffmpeg` on PATH, `fc-list`). This is the single change that makes macOS/Linux feasible and survives machine moves.
2. **Add CI.** The test suite exists (`tests/`, `web/smoke.mjs`) but runs manually. Add GitHub Actions: Python unittest matrix, `npm run build` + `tsc --noEmit`, schema round-trip test, and an optional FFmpeg smoke render on a pinned Linux build once item 1 lands.
3. **Schema versioning + migration hook.** `version: 1` is pinned with no migration path. Add a `migrations/` registry keyed by integer version with per-step upgraders invoked on load, so future model changes never strand saved projects.
4. **Render worker hardening.** One worker thread means a 1-hour render blocks all others. Add a bounded worker pool (configurable, default 2) and per-job temp-folder cleanup on failure; consider job priority for scene-only previews.

## B. Editor power tools (P1)

The editor today is scene-and-layer oriented with a single selection. These are the features a daily-use video editor misses most.

1. **Layer tracks on the timeline.** Layers exist only per scene; there is no per-layer clip row. Add optional layer track rows under each scene block showing layer spans and motion preset timing — even read-only at first — so animation timing is visible without opening the inspector.
2. **Multi-select and align/distribute on the stage.** Shift-click multi-select, bounding-box align (left/center/right/top/middle/bottom), distribute, and match-size actions. All are simple math over existing percent coordinates and pay off immediately for composition work.
3. **Canvas snapping and guides.** Reuse the timeline magnet concept: snap drags to canvas center, thirds, other layer centers, and scene edges; show temporary guide lines while dragging.
4. **Gradients, strokes, and shape corners.** Layers are solid fills. Extend the layer model with optional `fill` (solid or two-stop gradient), `stroke` (width/color), and per-corner radius for boxes. This affects `model.ts`, both renderers (CSS + Skia), and validation — a contained, high-visibility upgrade.
5. **Easing editor for presets.** The three built-in easings are limiting next to what `animate` code can do. Add a small cubic-bezier picker that compiles to a keyframe-sampled preset (or a new easing kind `bezier` with control points), keeping the existing math path intact.
6. **Rich text basics.** Per-layer multi-line text with line spacing and per-run bold/color is the minimum for title cards; today a layer is one styled string. Start with explicit `\n` rendering parity between browser and Skia, which is also the top text-parity bug source.

## C. Code engine upgrades (P1)

The sandbox is the app's differentiator; these deepen it without weakening safety.

1. **Image drawing in code.** `api.image(src, x, y, w, h, ...)` loading from `/art/` and `/media/` only, resolved by the worker process, cached, and included in the op stream (`image` op in `api/draw.py` + canvas equivalent in `Draw.tsx`). This closes the biggest expressive gap: code scenes currently cannot composite media.
2. **Video sampling in code (P2).** A `frame(src, t)` helper decoded by the renderer and sent as a pre-rendered bitmap op — expensive but feasible within the existing limits for short clips.
3. **Code ⇆ visual field sync for `animate`.** When a motion preset is code-owned, show its effective numeric result (x/y/rotation/scale/opacity over time) as a read-only graph in the Motion panel, with "freeze to keyframes" that converts the code result into an editable Keyframes preset. One-way but enormously useful for tweaking.
4. **Snippet library.** The Motion Lab templates are great; add a user snippet library (save named `draw`/`animate`/`score` fragments, insert from a picker) stored in SQLite alongside characters/templates.
5. **Linter hints in the editor.** Encode the AST whitelist as a CodeMirror lint (unavailable imports, private names, missing entry point) so errors appear while typing instead of only at validation.

## D. Preview and playback (P1/P2)

1. **Preview quality toggle (P1).** A "fast/accurate" switch: fast skips code refetch and video sync for scrubbing; accurate is the current behavior. Cheap, and removes the main scrub jank on scripted scenes.
2. **Audio while scrubbing (P2).** Short tick previews of cues under the playhead when paused (like NLE scrub audio), using the already-synced `<audio>` elements at low volume.
3. **Thumbnail filmstrip on scene blocks (P2).** Generate per-scene thumbnails from `cover.png`-style single-frame renders (there is already an offscreen render path in the renderer) and cache them per project revision.

## E. Export and output (P1)

1. **Output presets and quality controls.** Expose CRF/bitrate, a preset dropdown (Draft / Standard / High), and a file-name/location field. Today the encoder quality flags are hardcoded (`global_quality 23`, `cq 20`).
2. **More containers.** WebM (VP9) is a natural second output; transparent WebM/ProRes 4444 unlocks overlay workflows and matches the product's motion-graphics positioning.
3. **GIF export for scenes (P2).** Scene-only, fps-capped, palette optimized — a common sharing need that FFmpeg handles directly.
4. **Batch render queue (P2).** Queue multiple projects/scenes (the CLI can already drive this; add a UI list view and a `render --batch file.json`).
5. **Render cost estimator (P3).** With progress history stored per job, estimate minutes-of-render per minute-of-video per encoder and surface it in the Export dialog.

## F. AI-assisted creation (P1/P2 — the "Gen" in Gen_MotionStudio)

The product is deliberately provider-free today, and the prompt scaffolds are the right foundation. The next step that preserves the local-first principle:

1. **Optional local AI bridge.** A settings-gated, user-configured endpoint (Ollama/LM Studio or any OpenAI-compatible local server) that fills the existing loop: send the portable prompt → receive JSON → land it in the existing Validate & review → apply flow. No cloud dependency, no keys shipped with the app; the existing diff/reject UI becomes the safety layer.
2. **Generate images for scenes.** With the local bridge in place, allow "generate a background image for this scene" that writes into `data/media` and registers the asset — completing the Media-prompt round trip that today ends at a manual import.
3. **Prompt library per project.** Persist the instructions/prompts users build (currently ephemeral) so teams can refine and reuse them; the `Asset.prompt` and `Cue.prompt` fields show the pattern already exists.

## G. Content and workflow breadth (P2)

1. **Font management.** Let users point at a fonts folder, register fonts per project (with bundle inclusion and license metadata, mirroring the asset model), and expose them beyond the fixed Georgia/Arial/Impact trio. Renderer and preview must share the same registration list.
2. **Multilingual text.** Non-Latin fonts are untested in export; add a parity test scene set (long titles, RTL, CJK) and per-layer language tagging for future subtitle workflows.
3. **Project dashboard stats.** Duration, scene count, asset count, last render, unresolved warnings — surfaced in the Project library to make large libraries navigable.
4. **Reusable effect stacks.** Layers take one motion + one effect preset. A `stack` (ordered preset list) would compose e.g. Glow + Blur + Drift without duplicating presets.
5. **Markers with labels and colors.** Markers are bare timestamps today; extend to `{time, label, color}` for chapter-style navigation and export chapter metadata.

## H. Documentation and community (P2)

1. **Restore the `docs/` folder** with an architecture note (request lifecycle, render pipeline diagram, code engine data flow) and ADRs for the settled decisions in PRODUCT-SPEC §18 — new contributors currently reconstruct this from source.
2. **In-app help page** generated from API.md/UI-SPEC.md so the running app documents itself at `/help`.
3. **Example gallery.** Ship 2–3 additional example projects (one per code kind: scene code, character code, score) loadable from the Project library; `create_demo.py` already regenerates artwork/music, so examples are cheap to maintain.
4. **Keyboard shortcut sheet** in the command palette (Ctrl+K currently lists commands but not all shortcuts).

## I. Exploratory (P3)

1. **Collaborative or multi-tab safety.** The README warns "one editor tab per project." A lightweight guard (tab-lock via Web Locks API with a read-only banner for the second tab) removes a real data-loss footgun without full collaboration.
2. **Proxy/optimized media.** For 4K uploads, generate proxy assets at import for smooth preview, switching to originals at render.
3. **Plugin-style preset packs.** The op-list code format is already a stable target; signed, importable preset packs (motion/effect/style bundles as JSON) would let users share libraries via the existing bundle importer.
4. **Time-warp per scene.** Per-scene speed curves (ease the mapping of wall time to scene time) — small model addition, big creative payoff, and both renderers already centralize time computation.

---

## Suggested sequencing

1. **First sprint (P0):** configurable paths, CI, migration hook, worker pool — foundations with no UI churn.
2. **Second sprint (P1 core editor):** layer tracks read-only, multi-select/align, snapping, gradients/strokes.
3. **Third sprint (P1 engine/export):** code image drawing, easing editor, output presets, local AI bridge behind settings.
4. **Then (P2):** thumbnails, WebM/alpha, batch queue, fonts, docs folder, snippet library.

Each item above is scoped to fit the existing architecture: a strict validated model, one shared code engine for preview and render, and the patch-review loop as the safety net for any generated change.
