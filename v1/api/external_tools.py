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
- **Throwaway working directory**: tools run in an empty temp dir, never in
  the app folder, so a coding agent's file tools cannot touch app data
  (prompts are self-contained; nothing is applied silently — REQ EXT-3).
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
    exe = (tool.get("path") or "").strip() or preset.get("exe", "")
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
        # presets may embed a {prompt} placeholder (antigravity's -p)
        hints["stdin_prompt"] = "{prompt}" not in preset.get("baseArgs", [])
        argv += user_args  # user extras ride after the preset flags

    if model and tool.get("modelFlag"):
        argv += [tool["modelFlag"], model]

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
        # JSON Lines: take the last event that carries text
        try:
            events = [json.loads(line) for line in stdout.splitlines() if line.strip()]
            texts = [str(ev.get("text") or ev.get("message") or "")
                     for ev in events if isinstance(ev, dict)]
            texts = [t for t in texts if t]
            if texts:
                return texts[-1], "codex exec"
        except (ValueError, TypeError):
            pass
    if kind == "opencode":
        # reply then metadata; take everything before the first "---" line
        lines = stdout.splitlines()
        cut = next((i for i, l in enumerate(lines) if l.strip() == "---"), None)
        if cut is not None:
            return "\n".join(lines[:cut]), "opencode run"
        return stdout, "opencode run"
    # gemini, antigravity, custom: plain stdout
    return stdout, (tools_store.TOOL_PRESETS.get(kind, {}).get("label") or kind)


# --- running ---------------------------------------------------------------------


def run_tool(tool: dict, prompt: str, model: str = "") -> dict:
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
    cwd = tempfile.mkdtemp(prefix="motionstudio-tool-run-")
    env = _minimal_env()
    started = time.perf_counter()
    try:
        proc = subprocess.run(
            argv,
            input=(prompt[:MAX_PROMPT_CHARS] if hints.get("stdin_prompt", True) else None),
            capture_output=True,
            text=True,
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
    keys = ("PATH", "SYSTEMROOT", "COMSPEC", "TEMP", "TMP", "HOME",
            "USERPROFILE", "APPDATA", "LOCALAPPDATA", "CODEX_HOME",
            "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
            "XDG_STATE_HOME", "LANG", "TERM")
    return {k: os.environ[k] for k in keys if k in os.environ}


def test_tool(tid: str) -> dict:
    """One cheap invocation to verify the tool works (REQ EXT-2)."""
    tool = tools_store.get_tool_raw(tid)
    if not tool:
        return {"ok": False, "message": f"Tool {tid!r} not found", "model": ""}
    try:
        started = time.perf_counter()
        out = run_tool(tool, "Reply with the single word: ready", "")
        latency = int((time.perf_counter() - started) * 1000)
        return {
            "ok": bool(out["text"].strip()),
            "message": "Connected. Sample reply: " + out["text"].strip()[:60],
            "model": out.get("model", ""),
            "latencyMs": latency,
        }
    except RuntimeError as e:
        return {"ok": False, "message": str(e), "model": ""}


def list_tool_models(tid: str) -> list[str]:
    """Fetch models from a tool that supports listing (opencode models).

    REQ EXT-4: list/fetch where the tool supports it; elsewhere the user
    adds model ids manually exactly like provider models. The listing run
    honors the tool's own timeout (clamped to 15..600 s — a model listing
    should never need the full generation budget).
    """
    tool = tools_store.get_tool_raw(tid)
    if not tool:
        return []
    kind = tool.get("kind", "custom")
    if kind == "opencode":
        exe = (tool.get("path") or "").strip() or "opencode"
        timeout = max(15, min(600, int(tool.get("timeoutSec") or 60)))
        try:
            proc = subprocess.run([exe, "models"], capture_output=True, text=True,
                                  timeout=timeout, cwd=Path(__file__).resolve().parent.parent,
                                  env=_minimal_env())
            ids = _parse_model_lines(proc.stdout or "")
            if proc.returncode == 0 and ids:
                return ids
        except (subprocess.TimeoutExpired, FileNotFoundError, OSError):
            return []
    return []


def _parse_model_lines(stdout: str) -> list[str]:
    """Parse `opencode models` output (provider/model ids, one per line)."""
    ids = []
    for line in (stdout or "").splitlines():
        line = line.strip()
        if not line or line.startswith(("-", "=", "#")):
            continue
        token = line.split()[0]
        # keep "provider/model" ids; headers and prose have no slash
        if "/" in token:
            ids.append(token)
    return ids[:200]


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
    out = run_tool(tool, prompt, model)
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
