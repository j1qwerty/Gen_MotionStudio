import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const python = path.resolve(projectRoot, "..", "..", ".venv", "Scripts", "python.exe");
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
if (mode === "start" && !existsSync(path.join(projectRoot, "web", "dist", "index.html"))) {
  console.error("Built React app is missing. Run pnpm build first.");
  process.exit(1);
}

const apiArgs = ["-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", "8877"];
if (mode === "dev") apiArgs.push("--reload");

const api = spawn(python, apiArgs, { cwd: projectRoot, stdio: "inherit" });
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const frontend = spawn(pnpm, ["--dir", "web", "run", mode === "dev" ? "dev" : "preview"], {
  cwd: projectRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
});

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  api.kill();
  frontend.kill();
  process.exitCode = code;
}

api.on("error", (error) => {
  console.error("Could not start the API:", error.message);
  stop(1);
});
frontend.on("error", (error) => {
  console.error("Could not start the React server:", error.message);
  stop(1);
});
api.on("exit", (code) => { if (!stopping) stop(code ?? 1); });
frontend.on("exit", (code) => { if (!stopping) stop(code ?? 1); });
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

console.log(mode === "dev"
  ? "API: http://127.0.0.1:8877 | React/Vite: http://127.0.0.1:5173"
  : "API: http://127.0.0.1:8877 | React preview: http://127.0.0.1:4174");
