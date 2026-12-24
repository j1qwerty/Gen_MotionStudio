# Upstream module analysis for MotionStudio

Scope: the active app is `api/` + `web/`. `web2/` was intentionally excluded. This is a module map for deciding what to adopt; it is not an integration plan.

## Repositories inspected

| Repository | Local checkout | What it is | License note |
| --- | --- | --- | --- |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | [`motionVideo/references/hyperframes`](../../motionVideo/references/hyperframes) | HTML/CSS/JS composition model, editor, deterministic browser capture and render pipeline, catalog and integrations | Apache-2.0 |
| [Remotion](https://github.com/remotion-dev/remotion) | [`motionVideo/references/remotion`](../../motionVideo/references/remotion) | React video composition framework, renderer, player, Studio, media/effects and cloud rendering packages | Custom license with eligibility and company-license terms; review before use |

The existing checkout named `openmotion` is `nexu-io/openmotion`, not the requested `remotion-dev/remotion`. It was not used as a substitute. Remotion was cloned into its own reference directory for inspection.

## HyperFrames modules

| Module | Purpose | Fit for MotionStudio | Integration note |
| --- | --- | --- | --- |
| `@hyperframes/core` | Composition types, parsing, HTML generation, timing compilation, runtime and frame adapters | High: a candidate core model/runtime to replace or bridge the custom scene/layer model | Model uses authored HTML compositions; map current project schema first |
| `@hyperframes/parsers` | Parse supported composition sources into structured elements | High: import/edit workflows and source interoperability | Parser inputs and accepted composition contract need checking |
| `@hyperframes/lint` | Validate composition contracts and catch authoring issues | High: strengthen current validation and AI-generated output checks | Can be used at validation boundary before preview/apply |
| `@hyperframes/engine` | Seekable page-to-video capture using browser automation and FFmpeg | High: render engine candidate | Compare determinism, Windows support, browser setup and current API worker lifecycle |
| `@hyperframes/producer` | Full pipeline for capture, encoding, audio mix and output formats | High: candidate replacement for custom renderer pipeline | Node.js 22.19+, FFmpeg and pinned Chrome required |
| `@hyperframes/studio` | React preview, timeline, source editor, property panel, player state and overlays | High: editor UI components or full editor baseline | Existing app is React; review UX and data model compatibility |
| `@hyperframes/studio-server` | API server backing the HyperFrames Studio UI | Medium: reference for API/editor boundary | Existing FastAPI API would need an adapter or route strategy |
| `@hyperframes/player` | Embeddable web component for composition playback | High: preview/player candidate | Determine whether it can render the chosen project representation |
| `@hyperframes/shader-transitions` | WebGL shader transitions | Medium-high: expand scene transitions and visual effects | Browser/GPU support and export parity need validation |
| `@hyperframes/inspector` | Inspect composition structure and timing | Medium: author/debug tooling | Useful for diagnostics, likely not a user-facing app module initially |
| `@hyperframes/cli` | Create, preview, lint and render compositions from the terminal | Medium-high: local automation and project workflows | Can complement the API if projects can be expressed in its format |
| `@hyperframes/sdk` | Programmatic SDK for working with HyperFrames | Medium: integration boundary for app services | Inspect exports and compatibility with the app’s Python API |
| `@hyperframes/share` | Share/render workflow helpers | Medium: project sharing and collaboration | Check deployment and storage assumptions |
| `@hyperframes/aws-lambda` | Distributed render SDK and AWS Lambda deployment surface | Optional: scale render jobs | Requires AWS infrastructure and operational cost |
| `@hyperframes/gcp-cloud-run` | Cloud Run rendering/deployment integration | Optional: scale render jobs | Requires GCP infrastructure and operational cost |
| `@hyperframes/registry` | Reusable blocks, components, examples and catalog | High: templates and motion/effect library | Review individual entries and their licenses/assets |
| HyperFrames skills | Agent workflows for authoring, migration, media use and style sampling | High: improve AI authoring prompts/workflows | Skills are workflow content, not runtime components |
| Producer regression/performance suites | Rendering parity, long-form, HDR, audio and performance checks | High: quality reference for the app’s renderer tests | Reuse test ideas; fixtures and baselines may be large or licensed separately |

## Remotion modules

| Module | Purpose | Fit for MotionStudio | Integration note |
| --- | --- | --- | --- |
| `remotion` / `@remotion/core` | React composition primitives, timing, sequences, interpolation and video configuration | High: alternative composition runtime for React-authored scenes | Replacing the schema/runtime is a substantial architecture choice |
| `@remotion/renderer` | Render Remotion compositions from Node.js/Bun | High: candidate renderer and render-job backend | Native compositor binaries and licensing apply |
| `@remotion/player` | Embed an interactive React preview in an app | High: preview/player candidate for `web` | Composition must be expressed as React/Remotion components |
| `@remotion/studio` | APIs and tooling for Remotion Studio | High: authoring/editor integration reference | Examine integration surface; Studio is not a drop-in timeline for the current schema |
| `@remotion/studio-server` and `studio-protocol` | Studio server and communication protocol | Medium: reference for editor/server split | Protocol compatibility and versioning should be checked |
| `@remotion/transitions` | Transition primitives for Remotion compositions | High: expand scene transition library | Requires Remotion composition format |
| `@remotion/captions` | Caption data and caption-rendering primitives | High: improve captions/subtitles workflows | Align current dialogue/caption timing and formats |
| `@remotion/media` and `@remotion/media-utils` | Media components/utilities, including experimental WebCodecs media tags | High: media playback and editing features | Some media functionality is experimental; validate browser support |
| `@remotion/effects` | Visual effects for compositions | Medium-high: effect library | Composition/runtime coupling applies |
| `@remotion/three`, `@remotion/skia`, `@remotion/lottie`, `@remotion/rive` | Integrations for Three.js, Skia, Lottie and Rive content | Medium-high: advanced visuals and imported animation | Separate dependencies and compatibility/licensing per integration |
| `@remotion/shapes`, `@remotion/paths`, `@remotion/rough-notation` | Shape, path and annotation primitives | High: reusable graphics and annotation toolkit | Map primitives to current layer and drawing model |
| `@remotion/fonts`, `@remotion/google-fonts` | Font loading and Google Fonts helpers | High: reliable typography in preview and render | Network/font embedding and font licenses matter for deterministic renders |
| `@remotion/transitions`, `@remotion/light-leaks`, `@remotion/motion-blur`, `@remotion/noise`, `@remotion/starburst`, `@remotion/luts` | Ready-made transitions and visual effect packages | Medium-high: expand visual treatment library | Evaluate package-by-package and ensure preview/render parity |
| `@remotion/cli` and `@remotion/bundler` | Project commands and bundling for renderable compositions | High: build and automation workflow | Can replace custom build steps only after format migration |
| `@remotion/lambda` and `@remotion/cloudrun` | Serverless/distributed rendering | Optional: remote render scaling | Cloud provider setup, billing and license eligibility apply |
| `@remotion/captions`, `@remotion/openai-whisper`, `@remotion/whisper-web` | Caption primitives and speech transcription integrations | Medium-high: transcription/caption pipeline | Service/model costs, local runtime and privacy requirements vary |
| Templates and examples | Reference compositions for common video formats and workflows | High: starter projects and test fixtures | Treat examples as implementation references; inspect third-party media terms |
| Tests, test-utils and example-videos | Unit/integration and visual regression infrastructure | High: renderer and composition validation patterns | Learn from fixtures; do not assume upstream tests certify our integration |

## Main coverage areas across both projects

| Area | Relevant modules | What they provide |
| --- | --- | --- |
| Composition model and timing | HyperFrames Core; Remotion core | Structured scenes, frame/time semantics, reusable composition primitives |
| Preview playback | HyperFrames Player/Studio; Remotion Player/Studio | Scrubbing, playback, controls and editor preview surfaces |
| Timeline and authoring UI | HyperFrames Studio; Remotion Studio | Timeline, source/property editing and authoring workflows |
| Rendering | HyperFrames Engine/Producer; Remotion Renderer | Browser/composition capture, encoding and video output |
| Media and audio | HyperFrames Producer; Remotion Media/Media Utils | Media handling, audio workflows and browser/media integration |
| Captions and text | HyperFrames registry/skills; Remotion Captions | Caption primitives, styling and authoring patterns |
| Transitions and effects | HyperFrames Shader Transitions/Registry; Remotion Transitions/Effects | Reusable visual transitions and effects |
| AI/agent authoring | HyperFrames skills, CLI and SDK; Remotion agent plugins and templates | Agent-facing workflows, prompts, project scaffolding and automation patterns |
| Scale-out rendering | HyperFrames AWS/GCP packages; Remotion Lambda/Cloud Run | Distributed/cloud rendering options |
| Reliability | HyperFrames producer tests; Remotion tests/test-utils | Regression, integration, rendering and performance test patterns |

## Notes for the next decision

1. These are frameworks with different composition models, not feature libraries that can all be dropped into the current app unchanged.
2. MotionStudio’s current project is React + FastAPI, with a custom JSON project model and Python render logic. Renderer/player/editor adoption therefore has schema and runtime costs.
3. Remotion has a custom license with company eligibility conditions. Review its current license and commercial terms before copying or deploying it.
4. HyperFrames is Apache-2.0, but individual dependencies, registry entries, examples and assets can carry separate terms.
5. A sensible next step is to choose the composition/runtime direction first, then decide which editor, renderer, media, captions and cloud modules are compatible with it.

## Sources

- [HyperFrames repository](https://github.com/heygen-com/hyperframes), especially its README and package READMEs.
- [Remotion repository](https://github.com/remotion-dev/remotion), especially package manifests and `LICENSE.md`.
- Local app overview: [`MotionStudio/README.md`](../README.md), [`MotionStudio/API.md`](../API.md), [`MotionStudio/web/src/model.ts`](../web/src/model.ts).
