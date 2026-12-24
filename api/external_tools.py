"""External coding-agent tool runner (studio-prompt.md section 13, Phase 5).

Installed coding-agent CLIs — Claude Code, Codex, OpenCode, Gemini CLI,
Antigravity (agy), or any custom command — run as alternatives to API
providers everywhere the app uses AI (REQ EXT-1, EXT-3).

Design (informed by how t3code drives the same CLIs, REQ EXT-5):

- **One-shot invocation** with the prompt piped on stdin (avoids Windows'
  ~32k command-line length limit for long code-contract prompts) or passed
  as a final argument for tools that only accept it inline.
- **JSON output where the tool supports it** (claude --output-format json,
  codex exec --json): the runner parses the envelope for the final reply
  text; plain text otherwise.
- Each invocation gets a disposable folder under data/chats for this story.
  This sets its working directory. The tool retains its own OS permissions.
- **Timeouts and truncation**: each tool has a configurable timeout; long
  stderr tails are truncated in errors.
- **No environment leakage**: a minimal env (PATH, SYSTEMROOT, TEMP, HOME)
  is passed so the tool's auth lives in its own user profile, not app env
  vars; the app never reads tool credentials.

The tool backend is registered into the shared generation pipeline through
``generation.register_backend("tool", _tool_backend)`` so every existing
caller (HTTP routes, CLI commands, dialogue generation) can route requests
through a tool with zero call-site changes (REQ EXT-3).
"""
from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

from . import generation, tools_store

# Cap on the prompt handed to a tool (agents' context limits vary).
MAX_PROMPT_CHARS = 240_000
# Cap on tool output parsed into a generation result.
MAX_RESULT_CHARS = 400_000
DEFAULT_TIMEOUT_SEC = 600


# --- command building -----------------------------------------------------------


def resolve_executable(kind: str, configured_path: str = "") -> str:
    """Resolve the best runnable executable path for a tool kind.

    On Windows, npm/pnpm ``.cmd`` shims for OpenCode swallow or delay stdout
    under ``subprocess.run``; resolve directly to the native ``opencode.exe``
    when available. Also discovers Codex inside Microsoft Store WindowsApps
    packages and Antigravity under ``%LOCALAPPDATA%\\agy\\bin``.
    """
    raw = (configured_path or "").strip()
    if raw:
        # Unwrap OpenCode .cmd/.ps1 shim to its real native .exe when sitting beside node_modules
        p = Path(raw)
        if os.name == "nt" and kind == "opencode" and p.suffix.lower() in (".cmd", ".ps1", ""):
            unwrapped = _unwrap_opencode_exe(p)
            if unwrapped:
                return unwrapped
        if p.exists():
            return str(p)
        found = shutil.which(raw)
        if found:
            if os.name == "nt" and kind == "opencode":
                unwrapped = _unwrap_opencode_exe(Path(found))
                if unwrapped:
                    return unwrapped
            return found
        # If configured path was just the generic command name, try auto-detection
        if raw.lower() in ("codex", "opencode", "agy", "antigravity", "claude", "gemini"):
            detected = find_installed_executable(kind)
            if detected:
                return detected
        return raw
    return find_installed_executable(kind) or tools_store.TOOL_PRESETS.get(kind, {}).get("exe", "")


def _unwrap_opencode_exe(candidate: Path) -> str:
    """Find the native opencode.exe behind an npm/cli wrapper script."""
    base = candidate.parent if candidate.is_file() or candidate.suffix else candidate
    for rel in (
        Path("node_modules") / "@opencode" / "cli" / "bin" / "opencode.exe",
        Path("node_modules") / "opencode-ai" / "bin" / "opencode.exe",
        Path("..") / "opencode-v1" / "node_modules" / "opencode-ai" / "bin" / "opencode.exe",
    ):
        exe = (base / rel).resolve()
        if exe.is_file():
            return str(exe)
    return ""


def _parse_version_tuple(name: str) -> tuple:
    nums = re.findall(r"\d+", name)
    return tuple(int(n) for n in nums)


def _find_codex_windowsapps() -> str:
    """Locate codex.exe inside OpenAI.Codex WindowsApps installs."""
    if os.name != "nt":
        return ""
    roots = [
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "WindowsApps",
    ]
    candidates: list[Path] = []
    for root in roots:
        if not root.exists():
            continue
        try:
            for pkg in root.glob("OpenAI.Codex_*"):
                exe = pkg / "app" / "resources" / "codex.exe"
                if exe.is_file():
                    candidates.append(exe)
        except OSError:
            continue
    if candidates:
        candidates.sort(key=lambda p: _parse_version_tuple(p.parents[2].name), reverse=True)
        return str(candidates[0])
    # Fallback: PowerShell Get-AppxPackage if WindowsApps dir listing is restricted
    try:
        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                "(Get-AppxPackage OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=6,
        )
        loc = (proc.stdout or "").strip()
        if loc:
            exe = Path(loc) / "app" / "resources" / "codex.exe"
            if exe.is_file():
                return str(exe)
    except (subprocess.TimeoutExpired, OSError, FileNotFoundError):
        pass
    return ""


def find_installed_executable(kind: str) -> str:
    """Locate an installed CLI binary for a known tool kind."""
    home = Path.home()
    local_app = Path(os.environ.get("LOCALAPPDATA", home / "AppData" / "Local"))
    appdata = Path(os.environ.get("APPDATA", home / "AppData" / "Roaming"))
    if kind == "opencode":
        for name in ("opencode.exe", "opencode", "opencode.cmd"):
            found = shutil.which(name)
            if found:
                if os.name == "nt":
                    unwrapped = _unwrap_opencode_exe(Path(found))
                    if unwrapped:
                        return unwrapped
                return found
        for p in (
            Path(r"D:\cli\node_modules\@opencode\cli\bin\opencode.exe"),
            Path(r"D:\opencode-v1\node_modules\opencode-ai\bin\opencode.exe"),
            appdata / "npm" / "node_modules" / "@opencode" / "cli" / "bin" / "opencode.exe",
            home / ".opencode" / "bin" / "opencode.exe",
        ):
            if p.is_file():
                return str(p)
        return ""
    if kind == "codex":
        for name in ("codex.exe", "codex", "codex.cmd"):
            found = shutil.which(name)
            if found:
                return found
        wa = _find_codex_windowsapps()
        if wa:
            return wa
        for p in (
            appdata / "npm" / "codex.cmd",
            local_app / "Programs" / "codex" / "codex.exe",
            home / ".local" / "bin" / "codex.exe",
        ):
            if p.is_file():
                return str(p)
        return ""
    if kind == "antigravity":
        for name in ("agy.exe", "agy"):
            found = shutil.which(name)
            if found:
                return found
        for p in (
            local_app / "agy" / "bin" / "agy.exe",
            home / ".local" / "bin" / "agy",
        ):
            if p.is_file():
                return str(p)
        return ""
    if kind == "claude":
        for name in ("claude.exe", "claude", "claude.cmd"):
            found = shutil.which(name)
            if found:
                return found
        for p in (
            home / ".local" / "bin" / "claude.exe",
            home / ".claude" / "local" / "claude.exe",
            appdata / "npm" / "claude.cmd",
        ):
            if p.is_file():
                return str(p)
        return ""
    if kind == "gemini":
        for name in ("gemini.exe", "gemini", "gemini.cmd"):
            found = shutil.which(name)
            if found:
                return found
        for p in (
            appdata / "npm" / "gemini.cmd",
            home / ".local" / "bin" / "gemini",
        ):
            if p.is_file():
                return str(p)
        return ""
    return ""


def _probe_version(exe: str) -> str:
    if not exe:
        return ""
    try:
        proc = subprocess.run(
            [exe, "--version"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
            env=_minimal_env(),
        )
        out = (proc.stdout or proc.stderr or "").strip().splitlines()
        return out[0].strip()[:80] if out else ""
    except (subprocess.TimeoutExpired, OSError, FileNotFoundError):
        return ""


def _auth_hint(kind: str) -> tuple[bool, str]:
    """Check whether local auth files appear present — never reads contents."""
    home = Path.home()
    if kind == "codex":
        codex_home = Path(os.environ.get("CODEX_HOME") or (home / ".codex"))
        if (codex_home / "auth.json").is_file():
            return True, "Codex login detected (~/.codex/auth.json)"
        return False, "Sign in with `codex login` if needed"
    if kind == "opencode":
        cfg = home / ".config" / "opencode" / "opencode.jsonc"
        cfg2 = home / ".config" / "opencode" / "opencode.json"
        svc = home / ".config" / "opencode" / "service.json"
        if cfg.is_file() or cfg2.is_file() or svc.is_file():
            return True, "OpenCode profile detected (~/.config/opencode)"
        return False, "OpenCode will use its configured providers"
    if kind == "antigravity":
        if (home / ".gemini" / "antigravity-cli").exists() or (home / ".gemini" / "antigravity").exists():
            return True, "Antigravity profile detected (~/.gemini/antigravity)"
        return False, "Sign in with `agy login` if needed"
    if kind == "claude":
        if (home / ".claude").exists():
            return True, "Claude profile detected (~/.claude)"
        return False, "Sign in with `claude` if needed"
    if kind == "gemini":
        if (home / ".gemini").exists():
            return True, "Gemini profile detected (~/.gemini)"
        return False, "Sign in with `gemini` if needed"
    return False, ""


def detect_installed_tools() -> list[dict]:
    """Scan the system for installed external AI CLI tools."""
    existing = tools_store.list_tools()
    by_kind: dict[str, dict] = {}
    for t in existing:
        by_kind.setdefault(t.get("kind", "custom"), t)

    detected = []
    for kind in ("opencode", "codex", "antigravity", "claude", "gemini"):
        preset = tools_store.TOOL_PRESETS[kind]
        exe = find_installed_executable(kind)
        auth_ok, auth_note = _auth_hint(kind)
        cfg = by_kind.get(kind)
        version = _probe_version(exe) if exe else ""
        needs_repair = False
        if cfg and exe:
            cur_path = (cfg.get("path") or "").strip()
            if not cur_path:
                needs_repair = True
            else:
                resolved = resolve_executable(kind, cur_path)
                if not Path(resolved).exists() and shutil.which(resolved) is None:
                    needs_repair = True
                elif os.name == "nt" and kind == "opencode" and cur_path.lower().endswith(".cmd"):
                    needs_repair = True
        detected.append({
            "kind": kind,
            "label": preset["label"],
            "installed": bool(exe),
            "path": exe,
            "version": version,
            "listModels": bool(preset.get("listModels")),
            "authDetected": auth_ok,
            "authNote": auth_note,
            "configured": bool(cfg),
            "toolId": cfg["id"] if cfg else "",
            "toolName": cfg["name"] if cfg else "",
            "modelCount": cfg.get("models", 0) if cfg else 0,
            "needsRepair": needs_repair,
            "lastTest": cfg.get("lastTest") if cfg else None,
        })
    return detected


def auto_setup_tools(kinds: list[str] | None = None, refresh_models: bool = True) -> dict:
    """Idempotently configure or repair detected installed CLI tools."""
    scan = detect_installed_tools()
    wanted = {k for k in kinds} if kinds else None
    configured = []
    updated = []
    models_fetched: dict[str, int] = {}
    errors: dict[str, str] = {}

    for item in scan:
        kind = item["kind"]
        if wanted is not None and kind not in wanted:
            continue
        if not item["installed"]:
            continue
        preset = tools_store.TOOL_PRESETS[kind]
        if item["configured"]:
            tid = item["toolId"]
            if item["needsRepair"]:
                tools_store.update_tool(tid, {
                    "path": item["path"],
                    "modelFlag": preset["modelFlag"],
                })
                updated.append({"id": tid, "kind": kind, "name": item["toolName"], "path": item["path"]})
        else:
            extra_args = "-c model_reasoning_effort=low" if kind == "codex" else ""
            doc = tools_store.add_tool(
                name=preset["label"],
                kind=kind,
                path=item["path"],
                args=extra_args,
                model_flag=preset["modelFlag"],
                timeout_sec=240 if kind in ("codex", "opencode", "antigravity") else 600,
                notes=f"Auto-configured ({item['version']})" if item["version"] else "Auto-configured",
            )
            tid = doc["id"]
            configured.append({"id": tid, "kind": kind, "name": doc["name"], "path": item["path"]})

        if refresh_models and item["listModels"]:
            try:
                entries = list_tool_models_detailed(tid)
                if entries:
                    tools_store.merge_models(tid, entries, source="fetched")
                    models_fetched[tid] = len(entries)
                else:
                    models_fetched[tid] = 0
            except Exception as e:
                errors[tid] = str(e)

    return {
        "configured": configured,
        "updated": updated,
        "modelsFetched": models_fetched,
        "errors": errors,
        "tools": tools_store.list_tools(),
        "detected": detect_installed_tools(),
    }


def build_command(tool: dict, model: str = "") -> tuple[list[str], dict]:
    """Build the argv (and stdin payload) for one tool run.

    Returns ``(argv, hints)`` where hints carries whether the prompt is read
    from stdin and any env overrides. Kinds follow the presets in
    tools_store.TOOL_PRESETS. User "extra arguments" ride after the preset's
    base args for every kind (the settings UI offers the field for all tools);
    a "custom" tool with a {prompt} placeholder in its args or a full command
    template uses it, otherwise the prompt is appended as the last argument.
    """
    kind = tool.get("kind", "custom")
    preset = tools_store.TOOL_PRESETS.get(kind, tools_store.TOOL_PRESETS["custom"])
    raw_exe = (tool.get("path") or "").strip() or preset.get("exe", "")
    exe = resolve_executable(kind, raw_exe) if kind != "custom" else raw_exe
    argv: list[str] = [exe]
    hints = {"stdin_prompt": True}
    user_args = _split_args(tool.get("args", ""))

    if kind == "custom":
        template = (tool.get("template") or "").strip()
        if template:
            # full command template: first token is the exe, {prompt} optional
            parts = _split_args(template)
            argv = list(parts)
            hints["stdin_prompt"] = "{prompt}" not in template
            argv += user_args
        else:
            argv += user_args
            hints["stdin_prompt"] = "{prompt}" not in tool.get("args", "")
    else:
        argv += list(preset.get("baseArgs", []))
        # presets may embed a {prompt} placeholder
        hints["stdin_prompt"] = "{prompt}" not in preset.get("baseArgs", [])
        argv += user_args  # user extras ride after the preset flags

    if model and tool.get("modelFlag"):
        argv += [tool["modelFlag"], model]

    # codex exec reads stdin cleanly when "-" is explicitly passed at the end
    if kind == "codex" and hints["stdin_prompt"] and "-" not in argv[1:]:
        argv.append("-")

    # placeholder substitution happens at run time (prompt not yet known here)
    return argv, hints


def _split_args(text: str) -> list[str]:
    """Split an args string honoring double-quoted segments.

    shlex semantics: quotes group but are stripped, so `--config "a b.json"`
    yields one token `a b.json` (a naive regex keeps the quote characters in
    the token, which no CLI expects). Unbalanced quotes fall back to
    whitespace splitting rather than raising.
    """
    try:
        lexer = shlex.shlex(text or "", posix=True)
        lexer.whitespace_split = True
        if os.name == "nt":
            # Windows paths use backslashes as separators, not shell escapes.
            lexer.escape = ""
        return list(lexer)
    except ValueError:
        return [s for s in (text or "").split() if s]


def _substitute_prompt(argv: list[str], stdin_prompt: bool, prompt: str) -> list[str]:
    """Place the prompt: substitute {prompt} placeholders, else append."""
    if any("{prompt}" in a for a in argv):
        return [a.replace("{prompt}", prompt) for a in argv]
    if not stdin_prompt:
        return list(argv) + [prompt]
    return [a for a in argv if a != "{prompt}"]


# --- output parsing --------------------------------------------------------------


def parse_output(kind: str, stdout: str, stderr: str) -> tuple[str, str]:
    """Extract the final reply text and a short tool note from a run.

    claude -p --output-format json returns one JSON envelope {"result": …};
    codex exec --json returns JSON Lines with a final event; opencode run
    prints the reply followed by session metadata; others print plain text.
    Returns (text, note) — note describes what the tool did (model, tokens)
    and is surfaced in the result metadata, never applied anywhere.
    """
    if kind == "claude":
        try:
            payload = json.loads(stdout)
            if isinstance(payload, dict):
                text = payload.get("result") or payload.get("text") or ""
                note = "claude code"
                usage = payload.get("usage") or {}
                if isinstance(usage, dict):
                    if usage.get("input_tokens") or usage.get("output_tokens"):
                        note += f" ({usage.get('input_tokens')}→{usage.get('output_tokens')} tok)"
                return str(text), note
        except (ValueError, TypeError):
            pass
    if kind == "codex":
        # JSON Lines: real Codex events put assistant text in item.text
        # (item.type == "agent_message") and failures in type=error/turn.failed.
        # Keep top-level ev["text"] / ev["message"] fallback for older shapes.
        try:
            events = [json.loads(line) for line in stdout.splitlines() if line.strip().startswith("{")]
            if events:
                texts: list[str] = []
                errors: list[str] = []
                usage_note = ""
                for ev in events:
                    if not isinstance(ev, dict):
                        continue
                    etype = str(ev.get("type") or "")
                    if etype == "error":
                        msg = ev.get("message") or (ev.get("error") or {}).get("message")
                        if msg:
                            errors.append(str(msg))
                        continue
                    if etype == "turn.failed":
                        err = ev.get("error") or {}
                        msg = err.get("message") if isinstance(err, dict) else str(err)
                        if msg:
                            errors.append(str(msg))
                        continue
                    if etype == "turn.completed":
                        usage = ev.get("usage") or {}
                        if isinstance(usage, dict) and (usage.get("input_tokens") or usage.get("output_tokens")):
                            usage_note = f" ({usage.get('input_tokens', 0)}→{usage.get('output_tokens', 0)} tok)"
                        continue
                    item = ev.get("item")
                    if isinstance(item, dict) and item.get("type") == "agent_message" and item.get("text"):
                        texts.append(str(item["text"]))
                        continue
                    val = ev.get("text") or ev.get("message")
                    if val:
                        texts.append(str(val))
                if texts:
                    return texts[-1], "codex exec" + usage_note
                if errors:
                    raise RuntimeError(errors[-1][:300])
        except (ValueError, TypeError):
            pass
    if kind == "antigravity":
        # agy --output-format json returns {"status":"SUCCESS","response":"...","usage":{...}}
        for candidate in (stdout.strip(), *reversed([l.strip() for l in stdout.splitlines() if l.strip().startswith("{")])):
            try:
                payload = json.loads(candidate)
            except (ValueError, TypeError):
                continue
            if isinstance(payload, dict) and ("response" in payload or "status" in payload):
                status = str(payload.get("status") or "").upper()
                if status and status not in ("SUCCESS", "OK"):
                    err = payload.get("error") or payload.get("message") or status
                    raise RuntimeError(f"Antigravity failed ({status}): {str(err)[:300]}")
                text = payload.get("response") or payload.get("result") or payload.get("text") or ""
                note = "antigravity"
                usage = payload.get("usage") or {}
                if isinstance(usage, dict) and (usage.get("input_tokens") or usage.get("output_tokens")):
                    note += f" ({usage.get('input_tokens', 0)}→{usage.get('output_tokens', 0)} tok)"
                return str(text), note
    if kind == "opencode":
        # --format json emits NDJSON events: {"type":"text","part":{"type":"text","text":"..."}}
        json_lines = [l.strip() for l in stdout.splitlines() if l.strip().startswith("{")]
        if json_lines:
            chunks: list[str] = []
            errors: list[str] = []
            parsed_any = False
            for line in json_lines:
                try:
                    ev = json.loads(line)
                except (ValueError, TypeError):
                    continue
                if not isinstance(ev, dict):
                    continue
                parsed_any = True
                etype = str(ev.get("type") or "")
                if etype == "text":
                    part = ev.get("part") or {}
                    if isinstance(part, dict) and part.get("text"):
                        chunks.append(str(part["text"]))
                    elif ev.get("text"):
                        chunks.append(str(ev["text"]))
                elif etype == "error":
                    err = ev.get("error") or {}
                    msg = err.get("message") if isinstance(err, dict) else str(err or ev.get("message") or "")
                    if msg:
                        errors.append(str(msg))
            if chunks:
                return "".join(chunks), "opencode run"
            if parsed_any and errors:
                raise RuntimeError(errors[-1][:300])
        # Plain text fallback: reply then metadata separated by "---"
        lines = stdout.splitlines()
        cut = next((i for i, l in enumerate(lines) if l.strip() == "---"), None)
        if cut is not None:
            return "\n".join(lines[:cut]), "opencode run"
        return stdout, "opencode run"
    # gemini, custom: plain stdout
    return stdout, (tools_store.TOOL_PRESETS.get(kind, {}).get("label") or kind)


# --- running ---------------------------------------------------------------------


def run_tool(tool: dict, prompt: str, model: str = "", project_id: str = "") -> dict:
    """Run one prompt through an external tool. Returns the result dict.

    The prompt goes in; the reply text comes out; nothing is applied (the
    caller pushes it through the standard validate → preview → diff → apply
    loop; REQ EXT-3). Errors raise RuntimeError with actionable text.
    """
    if not prompt or not prompt.strip():
        raise RuntimeError("Empty prompt for external tool.")
    tool = tool if isinstance(tool, dict) else {}
    if not tool.get("enabled", True):
        raise RuntimeError(f"Tool {tool.get('name')} is disabled.")
    if not (tool.get("path") or "").strip():
        raise RuntimeError(f"Tool {tool.get('name')} has no executable path configured.")
    argv, hints = build_command(tool, model)
    exe = argv[0] if argv else ""
    if not exe:
        raise RuntimeError(f"Tool {tool.get('name')} resolves to an empty command.")
    if shutil.which(exe) is None and not Path(exe).exists():
        raise RuntimeError(
            f"Tool executable not found: {exe!r}. Check the path in Tool settings."
        )

    argv = _substitute_prompt(argv, hints.get("stdin_prompt", True), prompt[:MAX_PROMPT_CHARS])
    timeout = max(15, min(7200, int(tool.get("timeoutSec") or DEFAULT_TIMEOUT_SEC)))
    # The disposable cwd remains inside ignored app data, grouped by project;
    # each call gets a fresh folder and receives no project files by default.
    scope = project_id if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", project_id or "") else "unscoped"
    from .store import chat_directory
    tool_root = chat_directory() / scope / "tool-runs"
    tool_root.mkdir(parents=True, exist_ok=True)
    cwd = tempfile.mkdtemp(prefix="call-", dir=tool_root)
    env = _minimal_env()
    started = time.perf_counter()
    try:
        proc = subprocess.run(
            argv,
            input=(prompt[:MAX_PROMPT_CHARS] if hints.get("stdin_prompt", True) else None),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            cwd=cwd,
            env=env,
            shell=False,
        )
    except subprocess.TimeoutExpired as e:
        raise RuntimeError(
            f"Tool {tool.get('name')} timed out after {timeout}s. "
            "Increase the timeout in tool settings.") from e
    except FileNotFoundError as e:
        raise RuntimeError(
            f"Tool executable not found: {exe!r} ({e}). Check the path in tool settings.") from e
    finally:
        shutil.rmtree(cwd, ignore_errors=True)

    stdout = (proc.stdout or "")[:MAX_RESULT_CHARS]
    stderr = (proc.stderr or "")[:4000]
    if proc.returncode != 0 and not stdout.strip():
        raise RuntimeError(
            f"Tool {tool.get('name')} failed (exit {proc.returncode}): "
            f"{stderr.strip()[:300] or 'no output'}")
    text, note = parse_output(kind=tool.get("kind", "custom"), stdout=stdout, stderr=stderr)
    if not text.strip() and stderr.strip():
        raise RuntimeError(
            f"Tool {tool.get('name')} produced no reply. stderr: {stderr.strip()[:300]}")
    return {
        "text": text,
        "backend": "tool",
        "toolId": tool.get("id", ""),
        "tool": tool.get("name"),
        "model": model or "",
        "note": note,
        "returncode": proc.returncode,
        "elapsed_ms": int((time.perf_counter() - started) * 1000),
    }


def _minimal_env() -> dict:
    """A minimal, portable env for the tool subprocess.

    Windows needs SYSTEMROOT/COMSPEC for most CLIs to start at all; TEMP/TMP
    for temp files; HOME/USERPROFILE locate the tool's own login (codex/claude
    read their auth from the user profile, which is exactly what we want:
    their login, not ours). App env vars (keys, config) never leak in.
    """
    keys = (
        "PATH", "PATHEXT", "SYSTEMROOT", "COMSPEC", "TEMP", "TMP", "HOME",
        "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA",
        "ProgramFiles", "ProgramFiles(x86)", "CODEX_HOME",
        "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
        "XDG_STATE_HOME", "LANG", "TERM",
    )
    return {k: os.environ[k] for k in keys if k in os.environ}


def test_tool(tid: str, model: str = "") -> dict:
    """One cheap invocation to verify the tool works (REQ EXT-2)."""
    tool = tools_store.get_tool_raw(tid)
    if not tool:
        return {"ok": False, "message": f"Tool {tid!r} not found", "model": ""}
    chosen = (model or "").strip()
    try:
        started = time.perf_counter()
        out = run_tool(tool, "Reply with the single word: ready", chosen)
        latency = int((time.perf_counter() - started) * 1000)
        res = {
            "ok": bool(out["text"].strip()),
            "message": "Connected. Sample reply: " + out["text"].strip()[:60],
            "model": out.get("model", "") or chosen,
            "latencyMs": latency,
        }
    except RuntimeError as e:
        res = {"ok": False, "message": str(e), "model": chosen}
    tools_store.record_test_result(tid, res)
    return res


def list_tool_models_detailed(tid: str) -> list[dict]:
    """Fetch models (with optional label/provider/description/hidden metadata)."""
    tool = tools_store.get_tool_raw(tid)
    if not tool:
        return []
    kind = tool.get("kind", "custom")
    if kind == "opencode":
        exe = resolve_executable(kind, (tool.get("path") or "").strip() or "opencode")
        timeout = max(15, min(600, int(tool.get("timeoutSec") or 60)))
        for attempt in range(3):
            try:
                proc = subprocess.run(
                    [exe, "models"],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=timeout,
                    cwd=Path(__file__).resolve().parent.parent,
                    env=_minimal_env(),
                )
                ids = _parse_model_lines(proc.stdout or "")
                if proc.returncode == 0 and ids:
                    return [
                        {
                            "id": mid,
                            "provider": mid.split("/", 1)[0] if "/" in mid else "",
                        }
                        for mid in ids
                    ]
            except (subprocess.TimeoutExpired, FileNotFoundError, OSError):
                return []
            if attempt < 2:
                time.sleep(1.2)
        return []
    if kind == "antigravity":
        exe = resolve_executable(kind, (tool.get("path") or "").strip() or "agy")
        timeout = max(15, min(120, int(tool.get("timeoutSec") or 60)))
        try:
            proc = subprocess.run(
                [exe, "models"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                cwd=Path(__file__).resolve().parent.parent,
                env=_minimal_env(),
            )
            entries = _parse_agy_model_lines(proc.stdout or "")
            if proc.returncode == 0 and entries:
                return entries
        except (subprocess.TimeoutExpired, FileNotFoundError, OSError):
            return []
        return []
    if kind == "codex":
        return _read_codex_models_cache()
    return []


def list_tool_models(tid: str) -> list[str]:
    """Fetch model IDs from a tool that supports listing."""
    return [m["id"] for m in list_tool_models_detailed(tid)]


def _parse_model_lines(stdout: str) -> list[str]:
    """Parse `opencode models` output (provider/model ids, one per line)."""
    ids: list[str] = []
    seen: set[str] = set()
    for line in (stdout or "").splitlines():
        line = line.strip()
        if not line or line.startswith(("-", "=", "#")):
            continue
        token = line.split()[0]
        # keep "provider/model" ids; headers and prose have no slash
        if "/" in token and token not in seen:
            seen.add(token)
            ids.append(token)
    return ids[:2500]


def _parse_agy_model_lines(stdout: str) -> list[dict]:
    """Parse `agy models` output (`model-id\\tDisplay Name`)."""
    out: list[dict] = []
    seen: set[str] = set()
    for line in (stdout or "").splitlines():
        line = line.strip()
        if not line:
            continue
        lower = line.lower()
        if lower.startswith("fetching ") or lower.startswith("available ") or lower.startswith("error"):
            continue
        if "\t" in line:
            mid, label = line.split("\t", 1)
            mid, label = mid.strip(), label.strip()
        else:
            parts = line.split(None, 1)
            mid = parts[0].strip()
            label = parts[1].strip() if len(parts) > 1 else ""
        if not mid or " " in mid or not re.match(r"^[A-Za-z0-9][A-Za-z0-9._:/-]*$", mid):
            continue
        if mid in seen:
            continue
        seen.add(mid)
        entry: dict = {"id": mid, "provider": "antigravity"}
        if label:
            entry["label"] = label
        out.append(entry)
    return out[:500]


def _read_codex_models_cache() -> list[dict]:
    """Read Codex CLI's local models cache without touching auth credentials."""
    home = Path.home()
    codex_home = Path(os.environ.get("CODEX_HOME") or (home / ".codex"))
    files = [
        codex_home / "models_cache.json",
        codex_home / "models_cache.codex_work_desktop.json",
    ]
    out: list[dict] = []
    seen: set[str] = set()
    for path in files:
        if not path.is_file():
            continue
        try:
            payload = json.loads(path.read_text(encoding="utf-8", errors="replace"))
        except (OSError, ValueError):
            continue
        rows = payload.get("models", []) if isinstance(payload, dict) else payload
        if not isinstance(rows, list):
            continue
        for m in rows:
            if not isinstance(m, dict):
                continue
            mid = str(m.get("slug") or m.get("id") or "").strip()
            if not mid or mid in seen:
                continue
            seen.add(mid)
            entry: dict = {"id": mid, "provider": "openai"}
            if m.get("display_name"):
                entry["label"] = str(m["display_name"])[:120]
            if m.get("description"):
                entry["description"] = str(m["description"])[:240]
            if m.get("visibility") == "hide":
                entry["hidden"] = True
            out.append(entry)
        if out:
            break
    return out[:500]


# --- the tool backend used by the shared pipeline (REQ EXT-3) --------------------


def _tool_backend(req: generation.GenerateRequest, tool_id: str, model: str) -> dict:
    """Run one generation request through an external tool."""
    if not tool_id:
        # fall back to the first enabled tool with any model
        for t in tools_store.list_tools():
            if t.get("enabled", True) and t.get("models", 0) > 0:
                tool_id = t["id"]
                break
        if not tool_id:
            raise RuntimeError("No external tool is configured. Add one in tool settings.")
    tool = tools_store.get_tool_raw(tool_id)
    if tool is None:
        raise RuntimeError(f"Tool {tool_id!r} not found")
    if not tool.get("enabled", True):
        raise RuntimeError(f"Tool {tool.get('name')} is disabled")
    model = _require_tool_model(tool_id, model)
    prompt = (req.prompt or req.instructions or "Produce the requested MotionStudio program.")
    if req.prompt and req.instructions:
        prompt = req.prompt + "\n\n## Extra instructions\n" + req.instructions
    out = run_tool(tool, prompt, model, str(req.context.get("projectId", "")))
    out["stage"] = req.stage
    out.pop("elapsed_ms", None)  # run_generation() re-times the whole call
    out["model"] = model
    return out


def _require_tool_model(tid: str, model: str) -> str:
    if model:
        return model
    rows = tools_store.list_models(tid)
    starred = [m for m in rows if m.get("starred")]
    if starred:
        return starred[0]["id"]
    if rows:
        return rows[0]["id"]
    return ""  # tools may run without a model (their own default)


generation.register_backend("tool", _tool_backend)
