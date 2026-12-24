import { useEffect, useState } from "react";
import {
  ExternalLink,
  Film,
  LoaderCircle,
  Square,
  Download,
  CircleHelp,
} from "lucide-react";
import { useStudio } from "./studio";
import { api, B, Modal } from "./ui";

type ServiceStatus = {
  available: boolean;
  ffmpeg: boolean;
  ffmpegPath: string;
  version: string;
  message: string;
};
type WorkspaceStatus = { exists: boolean; running: boolean; workspace: string };

async function longRequest<T>(
  path: string,
  body: unknown,
  timeoutMs: number,
): Promise<T> {
  try {
    const response = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok)
      throw Error(
        typeof result?.detail === "string"
          ? result.detail
          : `Request failed (${response.status})`,
      );
    return result as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError")
      throw Error(
        "The local HyperFrames request timed out. Check whether its window opened, then try again.",
      );
    throw err;
  }
}

export default function HyperFrames() {
  const { p, open } = useStudio();
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceStatus | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [studioUrl, setStudioUrl] = useState("");

  async function refresh() {
    try {
      const [service, copy] = await Promise.all([
        api<ServiceStatus>("hyperframes/status"),
        api<WorkspaceStatus>(
          `hyperframes/workspace/${encodeURIComponent(p.id)}`,
        ),
      ]);
      setStatus(service);
      setWorkspace(copy);
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, [p.id]);

  async function launch() {
    setBusy("open");
    setError("");
    setMessage("");
    // Reserve a browser tab while the local CLI starts, then navigate only to its validated loopback URL.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const result = await longRequest<{
        created: boolean;
        url: string;
        message: string;
      }>("hyperframes/open", { project: p }, 190_000);
      if (!result.url)
        throw Error(
          "HyperFrames started without returning its local Studio address.",
        );
      const url = new URL(result.url);
      if (
        url.protocol !== "http:" ||
        !["localhost", "127.0.0.1", "::1"].includes(url.hostname)
      )
        throw Error("HyperFrames returned an address outside this computer.");
      if (tab) tab.location.href = url.href;
      setStudioUrl(url.href);
      setMessage(result.message);
      await refresh();
    } catch (e) {
      tab?.close();
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  async function stop() {
    setBusy("stop");
    setError("");
    try {
      await api(`hyperframes/stop/${encodeURIComponent(p.id)}`, {});
      setMessage("HyperFrames preview stopped.");
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  async function exportVideo() {
    setBusy("export");
    setError("");
    try {
      const result = await longRequest<{ url: string }>(
        `hyperframes/export/${encodeURIComponent(p.id)}`,
        {},
        1_900_000,
      );
      const link = document.createElement("a");
      link.href = result.url;
      link.download = "";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setMessage("MP4 export finished from the editable HyperFrames copy.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <Modal wide title="Open in HyperFrames" close={() => open("")}>
      <div className="stack hyperframesDialog">
        <p className="muted">
          MotionStudio creates a separate, editable HTML video workspace from
          the current project, then opens HyperFrames Studio. Later opens reuse
          that workspace and never replace edits made there.
        </p>
        <div
          className="hyperframesStatus"
          style={{
            border: "1px solid var(--line)",
            borderRadius: 10,
            padding: 12,
            background: "var(--panel)",
          }}
        >
          <div className="row">
            <Film />
            <strong>HyperFrames {status?.version || "0.10.50"}</strong>
            <span className="grow" />
            <span
              className={status?.available ? "statusReady" : "statusMissing"}
            >
              {status?.available ? "Node.js ready" : "Node.js needed"}
            </span>
          </div>
          <small className="muted">
            {status?.message || "Checking the local Node.js setup…"}
          </small>
          <small className="muted">
            FFmpeg:{" "}
            {status?.ffmpeg
              ? status.ffmpegPath
              : "not detected; HyperFrames export may need FFmpeg on PATH"}
          </small>
        </div>
        <div
          className="hyperframesNotes"
          style={{
            border: "1px solid var(--line)",
            borderRadius: 10,
            padding: 12,
          }}
        >
          <div className="row">
            <CircleHelp size={16} />
            <strong>What transfers</strong>
          </div>
          <ul>
            <li>
              Scene order and duration, backgrounds, text, image and video
              layers, and audio sources with cue positions.
            </li>
            <li>
              Dialogue/captions, MotionStudio style metadata, transitions,
              effects and motion presets remain in the MotionStudio source JSON.
              Audio trim, gain and fades are not yet translated into HyperFrames
              behavior.
            </li>
            <li>
              The native workspace is stored separately under MotionStudio data.
              Editing its HTML does not change the open MotionStudio project.
            </li>
          </ul>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p role="status" style={{ color: "var(--accent)", margin: 0 }}>
            {message}
          </p>
        )}
        <div className="row wrap end">
          {studioUrl && (
            <a
              className="btn bordered"
              href={studioUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink /> Open HyperFrames tab
            </a>
          )}
          <B
            disabled={!workspace?.exists || !!busy || !status?.available}
            onClick={exportVideo}
          >
            {busy === "export" ? (
              <LoaderCircle className="spin" />
            ) : (
              <Download />
            )}{" "}
            Export MP4
          </B>
          {workspace?.exists && (
            <B disabled={!!busy || !status?.available} onClick={stop}>
              {busy === "stop" ? <LoaderCircle className="spin" /> : <Square />}{" "}
              Stop preview
            </B>
          )}
          <B
            className="primary"
            disabled={!!busy || !status?.available}
            onClick={launch}
          >
            {busy === "open" ? (
              <LoaderCircle className="spin" />
            ) : (
              <ExternalLink />
            )}{" "}
            {workspace?.exists ? "Open editable copy" : "Create copy and open"}
          </B>
        </div>
      </div>
    </Modal>
  );
}
