import { useEffect, useRef, type CSSProperties } from "react";
import type { Cue, Layer, Preset, Project, Scene } from "../types";
import { startOf } from "../lib/utils";
import { useCueAudioUrl, useSceneFrame } from "../lib/program";
import { CanvasRenderer } from "./CanvasRenderer";
import { Spinner } from "./ui";
import { AlertCircle } from "lucide-react";

export function evalMotionPreset(m: Preset | undefined, localTime: number) {
  let x = 0,
    y = 0,
    r = 0,
    s = 1,
    o = 1;
  if (!m) return { x, y, r, s, o };
  const dur = Math.max(0.01, m.duration || 1);
  const v = Math.max(0, (localTime - (m.delay || 0)) / dur);
  const u = m.loop ? v % 1 : Math.min(1, v);
  const t =
    m.easing === "ease-out"
      ? 1 - (1 - u) ** 3
      : m.easing === "ease-in-out"
        ? u * u * (3 - 2 * u)
        : u;
  const n = m.intensity ?? 1;

  switch (m.action) {
    case "Rise":
      y = 8 * (1 - t) * n;
      break;
    case "Fade":
      o = t;
      break;
    case "Zoom":
      s = 1 - 0.3 * (1 - t) * n;
      break;
    case "Drift":
      x = 6 * t * n;
      break;
    case "Bounce":
      y = -6 * Math.sin(Math.PI * t) * n;
      break;
    case "Spin":
      r = 360 * t * n;
      break;
    case "Keyframes": {
      const k = m.frames || [];
      if (!k.length) break;
      const a = k.findLast((f) => f.time <= t) ?? k[0];
      const b = k.find((f) => f.time >= t) ?? k[k.length - 1];
      const q = a === b ? 0 : (t - a.time) / Math.max(1e-6, b.time - a.time);
      const lerp = (key: keyof typeof a) => a[key] + (b[key] - a[key]) * q;
      x = lerp("x");
      y = lerp("y");
      r = lerp("rotation");
      s = lerp("scale");
      o = lerp("opacity");
      break;
    }
  }
  return { x, y, r, s, o };
}

function VideoLayer({ src, time, playing }: { src: string; time: number; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const sync = () => {
      if (!v.duration) return;
      const target = time % v.duration;
      if (Math.abs(v.currentTime - target) > (playing ? 0.18 : 0.04)) v.currentTime = target;
      if (playing && v.paused) v.play().catch(() => {});
      if (!playing && !v.paused) v.pause();
    };
    sync();
    v.onloadedmetadata = sync;
  }, [src, time, playing]);
  return <video ref={ref} src={src} muted playsInline loop className="w-full h-full object-cover" />;
}

export function cueOffset(p: Project, c: Cue): number {
  const idx = c.scene ? p.scenes.findIndex((s) => s.id === c.scene) : -1;
  return (c.start || 0) + (idx >= 0 ? startOf(p, idx) : 0);
}

export function AudioCuePlayer({
  project,
  cue,
  time,
  playing,
  muted,
}: {
  project: Project;
  cue: Cue;
  time: number;
  playing: boolean;
  muted: boolean;
}) {
  const { url } = useCueAudioUrl(cue);
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const local = time - cueOffset(project, cue);
    if (!playing || muted || cue.muted || local < 0 || local >= cue.duration || !url) {
      a.pause();
      return;
    }
    const sync = () => {
      if (!a.duration) return;
      const target = cue.loop ? (cue.trim + local) % a.duration : cue.trim + local;
      if (target >= a.duration) {
        a.pause();
        return;
      }
      const fadeFactor = cue.fade ? Math.min(1, local / cue.fade, (cue.duration - local) / cue.fade) : 1;
      a.volume = Math.max(0, Math.min(1, cue.volume * fadeFactor));
      if (Math.abs(a.currentTime - target) > 0.18) a.currentTime = target;
      if (a.paused) a.play().catch(() => {});
    };
    sync();
    a.onloadedmetadata = sync;
    return () => {
      a.onloadedmetadata = null;
    };
  }, [time, project, cue, playing, muted, url]);

  return <audio ref={ref} src={url || undefined} preload="metadata" />;
}

export function ScenePreview({
  project,
  scene,
  time = 0,
  playing = false,
  safeGuides = false,
  quality = "accurate",
  selectedLayerId = "",
  onSelectLayer,
  onMoveLayer,
}: {
  project: Project;
  scene: Scene;
  time?: number;
  playing?: boolean;
  safeGuides?: boolean;
  quality?: "fast" | "accurate";
  selectedLayerId?: string;
  onSelectLayer?: (id: string) => void;
  onMoveLayer?: (id: string, x: number, y: number) => void;
}) {
  const { row, loading, error } = useSceneFrame(project, scene, time, playing, quality);
  const dragRef = useRef<{ id: string; startX: number; startY: number } | null>(null);

  const dur = Math.max(0.1, scene.duration || 1);
  const progress = Math.min(1, Math.max(0, time / dur));
  const fade = Math.min(1, time / Math.min(0.5, dur / 2));
  const pan = scene.camera.startsWith("Pan");
  const zoom = pan
    ? 1.12
    : 1 + 0.12 * (scene.camera === "Push in" ? progress : scene.camera === "Pull out" ? 1 - progress : 0);
  const shift = pan ? (scene.camera === "Pan left" ? 1 : -1) * (5 - 10 * progress) : 0;

  const layerStyle = (l: Layer): CSSProperties => {
    const mRow = row[`motion${l.id}`];
    const m = mRow
      ? {
          x: mRow.x ?? 0,
          y: mRow.y ?? 0,
          r: mRow.rotation ?? 0,
          s: mRow.scale ?? 1,
          o: mRow.opacity ?? 1,
        }
      : evalMotionPreset(
          project.presets.find((p) => p.id === l.motion),
          time,
        );
    const fx = project.presets.find((p) => p.id === l.effect);
    const n = fx?.intensity ?? 1;
    const filter =
      fx && !fx.code
        ? ({
            Shadow: `drop-shadow(0 0.35cqh ${0.6 * n}cqh rgba(0,0,0,0.65))`,
            Glow: `drop-shadow(0 0 ${1.4 * n}cqh ${l.color})`,
            Blur: `blur(${0.7 * n}cqh)`,
            Grayscale: `grayscale(${n})`,
          }[fx.action] ?? "")
        : "";

    return {
      position: "absolute",
      left: `${l.x + m.x}%`,
      top: `${l.y + m.y}%`,
      transform: `translate(-50%, -50%) rotate(${l.rotation + m.r}deg) scale(${m.s})`,
      opacity: l.opacity * m.o,
      color: l.color,
      fontFamily: l.font,
      fontSize: `${l.size}cqh`,
      filter: filter || undefined,
      lineHeight: 1.15,
      whiteSpace: l.type === "text" ? "pre-wrap" : undefined,
      textAlign: l.type === "text" ? "center" : undefined,
      ...(l.code
        ? { width: `${l.size}%`, aspectRatio: "16/9" }
        : l.type === "text"
          ? {}
          : {
              width: `${l.size}%`,
              ...(l.type === "circle" || l.type === "box"
                ? {
                    aspectRatio: "1",
                    background: l.color,
                    borderRadius: l.type === "circle" ? "9999px" : "6%",
                  }
                : {}),
            }),
    };
  };

  return (
    <div
      className="stage-frame w-full h-full rounded-lg bg-[#050508] border border-[var(--border-strong)] shadow-2xl"
      style={{ aspectRatio: `${project.width}/${project.height}` }}
      onPointerDown={() => onSelectLayer?.("")}
    >
      <div
        className="absolute inset-0"
        style={{
          opacity: scene.transition === "Fade" ? fade : 1,
          clipPath: scene.transition === "Wipe" ? `inset(0 ${100 - 100 * fade}% 0 0)` : undefined,
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            background: scene.background?.startsWith("#")
              ? scene.background
              : scene.background
                ? `center / cover url("${scene.background}")`
                : "#11101d",
            transform: `translateX(${shift}%) scale(${zoom})`,
          }}
        />

        {row.base && (
          <div className="absolute inset-0 pointer-events-none">
            <CanvasRenderer commands={row.base} />
          </div>
        )}

        {(scene.styles || []).map((sid) =>
          row[`style${sid}`] ? (
            <div key={`st-${sid}`} className="absolute inset-0 pointer-events-none">
              <CanvasRenderer commands={row[`style${sid}`]} />
            </div>
          ) : null,
        )}

        {scene.layers
          .filter((l) => !l.hidden)
          .map((l) => {
            const isSelected = selectedLayerId === l.id;
            return (
              <div
                key={l.id}
                style={layerStyle(l)}
                className={
                  onSelectLayer
                    ? `cursor-move ${isSelected ? "outline-2 outline-[#22d3ee] outline-offset-2" : "hover:outline-1 hover:outline-white/40"}`
                    : ""
                }
                onPointerDown={(e) => {
                  if (!onSelectLayer) return;
                  e.stopPropagation();
                  onSelectLayer(l.id);
                  dragRef.current = { id: l.id, startX: e.clientX, startY: e.clientY };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                onLostPointerCapture={() => {
                  dragRef.current = null;
                }}
                onPointerMove={(e) => {
                  const d = dragRef.current;
                  if (!onMoveLayer || !d || d.id !== l.id || !e.buttons) return;
                  const parent = e.currentTarget.parentElement;
                  if (!parent) return;
                  const rect = parent.getBoundingClientRect();
                  const nx = Math.round(l.x + ((e.clientX - d.startX) * 100) / Math.max(1, rect.width));
                  const ny = Math.round(l.y + ((e.clientY - d.startY) * 100) / Math.max(1, rect.height));
                  onMoveLayer(l.id, nx, ny);
                  d.startX = e.clientX;
                  d.startY = e.clientY;
                }}
              >
                {l.code ? (
                  row[`layer${l.id}`] ? (
                    <CanvasRenderer commands={row[`layer${l.id}`]} />
                  ) : null
                ) : l.type === "text" ? (
                  l.text
                ) : l.type === "video" ? (
                  <VideoLayer src={l.src} time={time} playing={playing} />
                ) : l.src ? (
                  <img src={l.src} alt="" draggable={false} className="w-full h-full object-contain pointer-events-none" />
                ) : null}
              </div>
            );
          })}

        {scene.layers
          .filter((l) => !l.hidden && row[`effect${l.id}`])
          .map((l) => (
            <div
              key={`fx-${l.id}`}
              style={{ ...layerStyle(l), width: `${l.size}%`, aspectRatio: "16/9", background: "none" }}
              className="pointer-events-none"
            >
              <CanvasRenderer commands={row[`effect${l.id}`]} />
            </div>
          ))}

        {project.captions && scene.caption && (
          <div className="absolute bottom-[6%] left-1/2 -translate-x-1/2 max-w-[84%] rounded-md bg-black/75 px-4 py-1.5 text-white text-center font-medium backdrop-blur-sm text-[3.4cqh]">
            {scene.caption}
          </div>
        )}
      </div>

      {safeGuides && <div className="safe-guide" />}

      {loading && (
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-black/75 border border-white/10 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur">
          <Spinner className="w-3 h-3" /> Rendering frame…
        </div>
      )}

      {error && (
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-start gap-2 rounded-lg bg-[#2a0d16]/92 border border-[var(--rose)]/45 px-3 py-2 text-[11px] text-rose-200 backdrop-blur font-mono-code">
          <AlertCircle className="w-3.5 h-3.5 text-[var(--rose)] shrink-0 mt-0.5" />
          <span className="truncate">{error}</span>
        </div>
      )}
    </div>
  );
}
