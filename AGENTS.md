# MotionStudio agent instructions

## Active application

- Work in `api/` and `web/` for the active app. Treat `web2/` as stale unless the user explicitly says otherwise.
- Preserve existing MotionStudio features and project compatibility when proposing or implementing editor changes.
- Keep research and implementation plans under `reference/` unless another destination is requested.

## HTML pages and UI design

- Before creating or materially redesigning an HTML page for MotionStudio, read and follow the shared design system at `E:\GenAI\motionVideo\design.md`.
- Reuse its principles for consistent components, theme tokens, typography, responsive layouts, accessibility, empty/loading/error/success states and contextual help.
- When design.md conflicts with an explicit user requirement, follow the user's requirement and document the deviation when it affects shared patterns.

## In-app Skills

- The application should expose a Skills section for discoverable, reusable guided workflows.
- Skills are separate from provider/API-key and coding-tool settings. A skill may use configured services, but declares its inputs, required capabilities, allowed operations, outputs and data-change behavior.
- Project-changing skills must use validation, preview and diff before an explicit apply action. Do not run unknown skill shell commands silently.
