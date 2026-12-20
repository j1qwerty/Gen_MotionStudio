"""Windows development API worker. Exit 75 asks run-stack.mjs to restart the API after renders finish."""
import asyncio
from pathlib import Path

import uvicorn

from . import store


def sources():
    root = Path(__file__).parent
    return {file: file.stat().st_mtime_ns for file in root.glob("*.py") if file.is_file()}


async def serve():
    # The stock Windows reloader uses a console-wide CTRL_C_EVENT, which
    # also interrupts Vite and pnpm when the two share a terminal.
    initial = sources()
    server = uvicorn.Server(uvicorn.Config("api.main:app", host="127.0.0.1", port=8896))
    task = asyncio.create_task(server.serve())
    while not task.done():
        await asyncio.wait([task], timeout=0.6)
        if not server.started or server.should_exit or task.done():
            continue
        try:
            if sources() == initial:
                continue
        except FileNotFoundError:
            continue  # An editor is replacing a file.
        jobs = await asyncio.to_thread(store.rows, "jobs")
        if any(j.get("status") in ("queued", "running") for j in jobs):
            continue
        print("API sources changed. Reloading...", flush=True)
        server.should_exit = True
        await task
        return 75
    await task
    return 0 if server.started else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(serve()))
