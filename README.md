# MotionStudio

[Studio and planning guide](docs/studio-workflows.md) · [API and CLI](API.md) · [Implementation plan](reference/implementation-plan.md) · [Editor research](reference/comprehensive-editor-plan.html)

The active editor lives in `web/` and uses the FastAPI service in `api/`. Use this workflow from the MotionStudio root after the initial setup.

```powershell
Set-Location E:\GenAI\MotionStudio
pnpm dev
```

Open [Studio](http://127.0.0.1:5173/). The API listens on port 8877. Use **Plan** for stories and schedules, **Skills** for reusable instructions and **Studio** for direct editing. Keep the API running for scheduled work.

For a production preview, stop the development stack first. Build the active editor and start both services.

```powershell
pnpm --dir web run build
pnpm start
```

Open [the built app](http://127.0.0.1:4174/). See [tests](TESTS.md) for the existing test suites. The new planning regressions are in [tests/test_planning.py](tests/test_planning.py).
