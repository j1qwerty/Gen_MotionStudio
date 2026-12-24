import {useFrame,useSound} from './program'
import {Drawing} from './Draw'
import { useRef, useEffect, type CSSProperties } from "react";
import {
  startOf,
  type Project,
  type Scene,
  type Layer,
  type Cue,
  type Preset,
} from "./model";
import { captionPresets } from "./captions";
export function pose(m: Preset | undefined, local: number) {
  let x = 0,
    y = 0,
    r = 0,
    s = 1,
    o = 1;
  if (m) {
    const v = Math.max(0, (local - m.delay) / m.duration),
      u = m.loop ? v % 1 : Math.min(1, v),
      t =
        m.easing === "ease-out"
          ? 1 - (1 - u) ** 3
          : m.easing === "ease-in-out"
            ? u * u * (3 - 2 * u)
            : u,
      n = m.intensity;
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
        const k = m.frames;
        if (!k.length) break;
        const a = k.findLast((f) => f.time <= t) ?? k[0],
          b = k.find((f) => f.time >= t) ?? k[k.length - 1],
          q = a === b ? 0 : (t - a.time) / (b.time - a.time);
        const f = (key: keyof typeof a) => a[key] + (b[key] - a[key]) * q;
        x = f("x");
        y = f("y");
        r = f("rotation");
        s = f("scale");
        o = f("opacity");
      }
    }
  }
  return { x, y, r, s, o };
}
function Film({
  src,
  time,
  playing,
}: {
  src: string;
  time: number;
  playing: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!;
    const sync = () => {
      if (!v.duration) return;
      const target = time % v.duration;
      if (Math.abs(v.currentTime - target) > (playing ? 0.18 : 0.035))
        v.currentTime = target;
      if (playing && v.paused) v.play().catch(() => {});
      if (!playing) v.pause();
    };
    sync();
    v.onloadedmetadata = sync;
  }, [src, time, playing]);
  return <video muted playsInline loop src={src} ref={ref} />;
}
export const offset = (p: Project, c: Cue) =>
  c.start +
  (c.scene
    ? startOf(
        p,
        p.scenes.findIndex((s) => s.id === c.scene),
      )
    : 0);
export function Sound({
  p,
  c,
  time,
  playing,
}: {
  p: Project;
  c: Cue;
  time: number;
  playing: boolean;
}) {
  const src=useSound(c);
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = ref.current!,
      t = time - offset(p, c);
    if (!playing || c.muted || t < 0 || t >= c.duration) {
      a.pause();
      return;
    }
    const sync = () => {
      if (!a.duration) return;
      const target = c.loop ? (c.trim + t) % a.duration : c.trim + t;
      if (target >= a.duration) {
        a.pause();
        return;
      }
      a.volume = Math.min(
        1,
        c.volume *
          (c.fade ? Math.min(1, t / c.fade, (c.duration - t) / c.fade) : 1),
      );
      if (Math.abs(a.currentTime - target) > 0.15) a.currentTime = target;
      if (a.paused) a.play().catch(() => {});
    };
    sync();
    a.onloadedmetadata = sync;
    return () => {
      a.onloadedmetadata = null;
    };
  }, [time, p, c, playing, src]);
  return <audio src={src||undefined} ref={ref} preload="metadata" />;
}
export function Preview({
  p,
  s,
  time = 1,
  playing = false,
  safe = false,
  selected = "",
  select,
  position,
}: {
  p: Project;
  s: Scene;
  time?: number;
  playing?: boolean;
  safe?: boolean;
  selected?: string;
  select?: (l: string) => void;
  position?: (id: string, x: number, y: number) => void;
}) {
  const {row,error,loading}=useFrame(p,s,time,playing)
  const progress = Math.min(1, Math.max(0, time / s.duration)),
    fade = Math.min(1, time / Math.min(0.5, s.duration / 2)),
    pan = s.camera.startsWith("Pan");
  const z = pan
    ? 1.12
    : 1 +
      0.12 *
        (s.camera === "Push in"
          ? progress
          : s.camera === "Pull out"
            ? 1 - progress
            : 0);
  const shift = pan
    ? (s.camera === "Pan left" ? 1 : -1) * (5 - 10 * progress)
    : 0;
  const drag = useRef<{ id: string; x: number; y: number } | undefined>(
    undefined,
  );
  function style(l: Layer): CSSProperties {
    const {
      x,
      y,
      r,
      s: scale,
      o,
    } = row["motion"+l.id]?{x:row["motion"+l.id].x??0,y:row["motion"+l.id].y??0,r:row["motion"+l.id].rotation??0,s:row["motion"+l.id].scale??1,o:row["motion"+l.id].opacity??1}:pose(
      p.presets.find((m) => m.id === l.motion),
      time,
    );
    const effect = p.presets.find((m) => m.id === l.effect),
      n = effect?.intensity ?? 1;
    const filter = effect && !effect.code
      ? (
          {
            Shadow: "drop-shadow(0 .35cqh " + 0.55 * n + "cqh #20142885)",
            Glow: "drop-shadow(0 0 " + 1.3 * n + "cqh " + l.color + ")",
            Blur: "blur(" + 0.7 * n + "cqh)",
            Grayscale: "grayscale(" + n + ")",
          } as Record<string, string>
        )[effect.action]
      : "";
    return {
      left: l.x + x + "%",
      top: l.y + y + "%",
      transform:
        "translate(-50%,-50%) rotate(" +
        (l.rotation + r) +
        "deg) scale(" +
        scale +
        ")",
      opacity: l.opacity * o,
      color: l.color,
      fontFamily: l.font,
      fontSize: l.size + "cqh",
      filter,
      ...(l.code?{width:l.size+"%",aspectRatio:"16/9"}:l.type === "text"
        ? {}
        : {
            width: l.size + "%",
            ...(["circle", "box"].includes(l.type)
              ? {
                  aspectRatio: 1,
                  background: l.color,
                  borderRadius: l.type === "circle" ? "100%" : "4%",
                }
              : {}),
          }),
    };
  }
  const projectTime = startOf(p, Math.max(0, p.scenes.findIndex((item) => item.id === s.id))) + time;
  const cue = p.captions ? (p.captionCues || []).find((item) => item.start <= projectTime && projectTime < item.end) : undefined;
  const captionStyle = (p.captionStyles || []).find((item) => item.id === p.captionStyle) || captionPresets.find((item) => item.id === p.captionStyle) || captionPresets[0];
  const activeWord = cue?.words?.find((word) => word.start <= projectTime && projectTime < word.end);
  return (
    <div
      className="frame"
      style={{ aspectRatio: p.width + "/" + p.height }}
      onPointerDown={() => select?.("")}
    >
      <div
        className="picture"
        style={{
          opacity: s.transition === "Fade" ? fade : 1,
          clipPath: s.transition === "Wipe" ? `inset(0 ${100-100*fade}% 0 0)` :
            s.transition === "Wipe up" ? `inset(${100-100*fade}% 0 0)` :
            s.transition === "Curtain" ? `inset(0 ${50-50*fade}%)` :
            s.transition === "Iris" ? `circle(${Math.SQRT1_2*100*fade}% at center)` : undefined,
        }}
      >
        <div
          className="backdrop"
          style={{
            background: s.background.startsWith("#")
              ? s.background
              : 'center / cover url("' + s.background + '")',
            transform: "translateX(" + shift + "%) scale(" + z + ")",
          }}
        />
        {row.base&&<div className="drawBase"><Drawing commands={row.base}/></div>}
        {s.layers
          .filter((l) => !l.hidden)
          .map((l) => (
            <div
              key={l.id}
              className={
                "artLayer " +
                (select ? "editable " : "") +
                (selected === l.id ? "picked" : "")
              }
              style={style(l)}
              onPointerDown={(e) => {
                if (!select) return;
                e.stopPropagation();
                select(l.id);
                drag.current = { id: l.id, x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={() => (drag.current = undefined)}
              onLostPointerCapture={() => (drag.current = undefined)}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!position || !d || d.id !== l.id || !e.buttons) return;
                const box =
                  e.currentTarget.parentElement!.getBoundingClientRect();
                position(
                  l.id,
                  Math.round(l.x + ((e.clientX - d.x) * 100) / box.width),
                  Math.round(l.y + ((e.clientY - d.y) * 100) / box.height),
                );
                d.x = e.clientX;
                d.y = e.clientY;
              }}
            >
              {l.code ? (row["layer"+l.id]&&<Drawing commands={row["layer"+l.id]}/>): l.type === "text" ? (
                l.text
              ) : l.type === "video" ? (
                <Film src={l.src} time={time} playing={playing} />
              ) : l.src ? (
                <img src={l.src} alt="" draggable={false} />
              ) : null}
            </div>
          ))}
        {s.layers.filter(l=>row["effect"+l.id]&&!l.hidden).map(l=><div key={l.id} className="artLayer overlayArt" style={{...style(l),width:l.size+"%",aspectRatio:"16/9",background:"none"}}><Drawing commands={row["effect"+l.id]}/></div>)}
        {cue ? <div className={"captions captionPreview " + captionStyle.placement} style={{ fontFamily: captionStyle.font, fontSize: captionStyle.size + "cqh", color: captionStyle.fillColor, WebkitTextStroke: `${captionStyle.outlineWidth * .1}px ${captionStyle.outlineColor}`, textShadow: captionStyle.shadow ? "0 2px 8px #000" : "none", left: captionStyle.marginX + "%", right: captionStyle.marginX + "%" }}>
          {captionStyle.grouping === "word" && cue.words?.length ? cue.words.map((word, index) => <span key={index} style={{ color: activeWord === word ? captionStyle.highlightColor : captionStyle.fillColor, marginRight: ".25em" }}>{word.text}</span>) : cue.text}
        </div> : p.captions && !p.captionCues?.length && s.caption && <div className="captions">{s.caption}</div>}
      </div>
      {(error||loading)&&<div className="drawingStatus">{error||"Preparing preview…"}</div>}
      {safe && <div className="safe" />}
    </div>
  );
}
