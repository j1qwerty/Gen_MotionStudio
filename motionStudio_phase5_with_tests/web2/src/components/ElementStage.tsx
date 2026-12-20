import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Grid,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ElementKind, FrameRow } from "../types";
import { codeKindForElement, clock } from "../lib/utils";
import { fetchElementPreview, fetchScoreBlob } from "../lib/program";
import { CanvasRenderer } from "./CanvasRenderer";
import { Button, Spinner } from "./ui";

type BgMode = "dark" | "grid" | "checker" | "light";

export function ElementStage({
  kind,
  code,
  name,
  data,
  duration = 6,
  runVersion = 0,
}: {
  kind: ElementKind;
  code: string;
  name: string;
  data?: Record<string, any>;
  duration?: number;
  runVersion?: number;
}) {
  const codeKind = codeKindForElement(kind);
  const [rows, setRows] = useState<FrameRow[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [t, setT] = useState(0);
  const [bg, setBg] = useState<BgMode>("grid");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioMuted, setAudioMuted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const sampleCount = 24;
  const times = useMemo(
    () => Array.from({ length: sampleCount }, (_, i) => Number(((i / sampleCount) * duration).toFixed(3))),
    [duration],
  );

  // Compile & fetch preview frames or WAV audio
  useEffect(() => {
    let alive = true;
    setError("");
    if (codeKind === "audio") {
      setRows(null);
      if (!code.trim()) {
        setAudioUrl("");
        return;
      }
      setLoading(true);
      let url = "";
      fetchScoreBlob({
        id: "preview",
        name: name || "Preview",
        kind: "music",
        src: "",
        scene: "",
        start: 0,
        trim: 0,
        duration: Math.max(2, Math.min(30, duration)),
        volume: 1,
        fade: 0,
        loop: false,
        muted: false,
        prompt: {},
        code,
      })
        .then((blob) => {
          if (!alive) return;
          url = URL.createObjectURL(blob);
          setAudioUrl(url);
        })
        .catch((e) => {
          if (alive) setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
      return () => {
        alive = false;
        if (url) URL.revokeObjectURL(url);
      };
    }

    setAudioUrl("");
    if (!code.trim()) {
      setRows(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchElementPreview(code, codeKind, duration, times)
      .then((res) => {
        if (!alive) return;
        setRows(res.rows);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [code, codeKind, duration, times, name, runVersion]);

  // Animation loop
  useEffect(() => {
    if (!playing || codeKind === "audio") return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT((prev) => (prev + dt) % Math.max(0.5, duration));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, codeKind]);

  const activeRow = useMemo(() => {
    if (!rows || !rows.length) return null;
    const idx = Math.max(0, Math.min(rows.length - 1, Math.floor((t / Math.max(0.1, duration)) * rows.length)));
    return rows[idx] ?? null;
  }, [rows, t, duration]);

  const paletteColors: string[] = Array.isArray(data?.colors) ? data.colors : [];

  const motionState = activeRow?.base && !Array.isArray(activeRow.base) && typeof activeRow.base === "object"
    ? (activeRow.base as { x?: number; y?: number; rotation?: number; scale?: number; opacity?: number })
    : null;

  return (
    <div ref={containerRef} className="flex flex-col h-full bg-[var(--bg-canvas)] rounded-lg border border-[var(--border)] overflow-hidden">
      {/* Canvas surface */}
      <div
        className={`relative flex-1 flex items-center justify-center p-4 overflow-hidden ${
          bg === "grid"
            ? "bg-studio-grid"
            : bg === "checker"
              ? "bg-checker"
              : bg === "light"
                ? "bg-[#f3f4f6]"
                : "bg-[#070709]"
        }`}
      >
        {codeKind === "audio" ? (
          <div className="w-full max-w-lg rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">{name || "Audio Preview"}</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Procedural `score(cue, api)` synthesis · {duration}s WAV
                </div>
              </div>
              <Button variant="ghost" size="xs" onClick={() => setAudioMuted((m) => !m)}>
                {audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </Button>
            </div>
            {/* Decorative waveform bars */}
            <div className="h-20 flex items-end gap-1 px-2 py-2 rounded-lg bg-[var(--bg-app)] border border-[var(--border)]">
              {Array.from({ length: 42 }, (_, i) => {
                const h = 18 + Math.abs(Math.sin(i * 0.45 + (code.length % 7))) * 74;
                return (
                  <div
                    key={i}
                    className="flex-1 rounded-full bg-gradient-to-t from-[var(--accent)] to-[var(--cyan)] opacity-80"
                    style={{ height: `${h}%` }}
                  />
                );
              })}
            </div>
            {audioUrl ? (
              <audio ref={audioRef} src={audioUrl} controls muted={audioMuted} className="w-full h-9" />
            ) : (
              <div className="text-[12px] text-[var(--text-muted)] text-center py-2">
                {loading ? "Synthesizing audio…" : "Write a score(cue, api) function and click Preview."}
              </div>
            )}
          </div>
        ) : codeKind === "motion" ? (
          <div className="relative w-full max-w-[680px] aspect-video rounded-lg border border-[var(--border-strong)] bg-[#0c0c14]/90 overflow-hidden flex items-center justify-center shadow-2xl">
            <div className="absolute inset-0 bg-studio-grid opacity-50" />
            <div
              className="relative flex flex-col items-center justify-center w-36 h-36 rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[var(--cyan)] text-white shadow-xl border border-white/25"
              style={{
                transform: `translate(${(motionState?.x ?? 0) * 6}px, ${(motionState?.y ?? 0) * 4}px) rotate(${motionState?.rotation ?? 0}deg) scale(${motionState?.scale ?? 1})`,
                opacity: motionState?.opacity ?? 1,
              }}
            >
              <span className="text-[12px] font-bold tracking-wide">{name || "MOTION"}</span>
              <span className="text-[10px] opacity-80 mt-0.5">animate(t)</span>
            </div>
            {motionState && (
              <div className="absolute bottom-2.5 left-2.5 flex gap-3 rounded-md bg-black/70 border border-white/10 px-2.5 py-1 text-[10px] font-mono-code text-white/85">
                <span>x: {(motionState.x ?? 0).toFixed(1)}</span>
                <span>y: {(motionState.y ?? 0).toFixed(1)}</span>
                <span>rot: {(motionState.rotation ?? 0).toFixed(1)}°</span>
                <span>scale: {(motionState.scale ?? 1).toFixed(2)}</span>
                <span>op: {(motionState.opacity ?? 1).toFixed(2)}</span>
              </div>
            )}
          </div>
        ) : code.trim() && Array.isArray(activeRow?.base) ? (
          <div className="w-full max-w-[820px] aspect-video rounded-lg overflow-hidden border border-[var(--border-strong)] shadow-2xl">
            <CanvasRenderer commands={activeRow.base} />
          </div>
        ) : kind === "palette" && paletteColors.length > 0 ? (
          <div className="w-full max-w-[760px] aspect-video rounded-xl overflow-hidden border border-[var(--border-strong)] shadow-2xl flex">
            {paletteColors.map((c, idx) => (
              <div
                key={`${c}-${idx}`}
                className="flex-1 flex flex-col items-center justify-end p-4 text-[12px] font-mono-code font-semibold"
                style={{ backgroundColor: c }}
              >
                <span className="px-2 py-0.5 rounded bg-black/50 text-white backdrop-blur">{c}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-[var(--text-muted)] max-w-sm">
            <div className="text-[13px] font-medium text-[var(--text-secondary)]">
              {loading ? "Compiling motion program…" : "No live preview code yet"}
            </div>
            <p className="text-[11px] mt-1">
              Switch to the Code tab to write Python or use AI Assist (Codex / Antigravity / OpenCode / API) to generate it.
            </p>
          </div>
        )}

        {loading && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/75 border border-white/10 px-2.5 py-1 text-[11px] text-white/90">
            <Spinner className="w-3 h-3" /> Compiling…
          </div>
        )}

        {error && (
          <div className="absolute bottom-3 left-3 right-3 flex items-start gap-2 rounded-lg bg-[#2a0d16]/95 border border-[var(--rose)]/50 px-3 py-2 text-[11px] text-rose-200 font-mono-code">
            <AlertCircle className="w-4 h-4 text-[var(--rose)] shrink-0 mt-0.5" />
            <div className="min-w-0 break-words">{error}</div>
          </div>
        )}
      </div>

      {/* Transport bar */}
      <div className="flex items-center gap-2 px-3 py-2 border-t border-[var(--border)] bg-[var(--bg-panel)] shrink-0">
        {codeKind !== "audio" && (
          <>
            <Button
              variant="primary"
              size="xs"
              className="w-7 h-7 p-0"
              onClick={() => setPlaying((p) => !p)}
              title={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </Button>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.05}
              value={t}
              onChange={(e) => {
                setPlaying(false);
                setT(Number(e.target.value));
              }}
              className="flex-1 min-w-20"
            />
            <span className="text-[11px] font-mono-code text-[var(--text-secondary)] whitespace-nowrap shrink-0 px-1">
              {clock(t)} / {clock(duration)}
            </span>
            <div className="h-4 w-px bg-[var(--border)] mx-1" />
          </>
        )}

        <div className="flex items-center gap-0.5 bg-[var(--bg-app)] p-0.5 rounded-md border border-[var(--border)]">
          {(["dark", "grid", "checker", "light"] as BgMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setBg(mode)}
              title={`Background: ${mode}`}
              className={`px-1.5 py-0.5 rounded text-[10px] capitalize cursor-pointer transition-colors ${
                bg === mode
                  ? "bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {mode === "grid" ? <Grid className="w-3 h-3" /> : mode}
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          size="xs"
          onClick={() => setT(0)}
          title="Restart preview"
          className="h-7 w-7 p-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => containerRef.current?.requestFullscreen?.()}
          title="Fullscreen preview"
          className="h-7 w-7 p-0"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}
