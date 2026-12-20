import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const python = path.resolve(
  projectRoot,
  "..",
  "..",
  ".venv",
  "Scripts",
  "python.exe",
);
const mode = process.argv[2];

if (!existsSync(python)) {
  console.error(`Shared Python environment not found: ${python}`);
  console.error("Run .\\setup.ps1 first.");
  process.exit(1);
}
if (mode !== "dev" && mode !== "start") {
  console.error("Usage: pnpm dev | pnpm start");
  process.exit(2);
}
if (
  mode === "start" &&
  !existsSync(path.join(projectRoot, "web-astra", "dist", "index.html"))
) {
  console.error("Built React app is missing. Run pnpm build first.");
  process.exit(1);
}

const watchApi = process.platform === "win32" && mode === "dev";
const apiArgs = watchApi
  ? ["-m", "api.dev"]
  : ["-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", "8896"];
if (!watchApi && mode === "dev") apiArgs.push("--reload");

function startApi() {
  const worker = spawn(python, apiArgs, {
    cwd: projectRoot,
    stdio: "inherit",
    windowsHide: true,
  });
  worker.on("error", (error) => {
    console.error("Could not start the API:", error.message);
    stop(1);
  });
  worker.on("exit", (code) => {
    if (stopping) return;
    if (watchApi && code === 75) api = startApi();
    else stop(code ?? 1);
  });
  return worker;
}
let api = startApi();
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const frontend = spawn(
  pnpm,
  ["--dir", "web-astra", "run", mode === "dev" ? "dev" : "preview"],
  {
    cwd: projectRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of [api, frontend]) {
    if (child.exitCode !== null || !child.pid) continue;
    if (process.platform === "win32") {
      spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
      });
    } else child.kill();
  }
  process.exitCode = code;
}

frontend.on("error", (error) => {
  console.error("Could not start the React server:", error.message);
  stop(1);
});
frontend.on("exit", (code) => {
  if (!stopping) stop(code ?? 1);
});
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

console.log(
  mode === "dev"
    ? "API: http://127.0.0.1:8896 | React/Vite: http://127.0.0.1:5196"
    : "API: http://127.0.0.1:8896 | React preview: http://127.0.0.1:4196",
);
