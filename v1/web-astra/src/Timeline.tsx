import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  Clapperboard,
  Scissors,
  CopyPlus,
  Trash2,
  Plus,
  Minus,
  Magnet,
  BookmarkPlus,
  Music2,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  CodeXml,
  Type,
  Mountain,
  Trees,
  Layers,
  Maximize,
  ChevronsUpDown,
  AudioLines,
} from "lucide-react";
import {
  type Project,
  type Layer,
  type Cue,
  lengthOf,
  startOf,
  clock,
  uid,
} from "./model";
import { Icon } from "./components";
import { cloneScene } from "./project";
import { offset } from "./Preview";
import { useSound } from "./program";
import { notice } from "./ui";
export const layerIcon = (l: Layer) =>
  l.type === "text" || l.name.startsWith("Title")
    ? Type
    : l.name.includes("Forest")
      ? Trees
      : l.name.includes("Mountain")
        ? Mountain
        : l.code
          ? CodeXml
          : Layers;

function Wave({ cue }: { cue: Cue }) {
  const src = useSound(cue),
    canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!src) return;
    let cancel = false;
    const ctx = new AudioContext();
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((b) => ctx.decodeAudioData(b))
      .then((buf) => {
        if (cancel || !canvas.current) return;
        const g = canvas.current.getContext("2d")!,
          data = buf.getChannelData(0),
          n = canvas.current.width;
        g.clearRect(0, 0, n, 64);
        g.fillStyle = "#74e3bd";
        const stride = (buf.sampleRate * cue.duration) / n;
        for (let j = 0; j < n; j += 3) {
          let a = 0;
          for (
            let i = 0;
            i < stride * 3;
            i += Math.max(1, Math.floor(stride / 15))
          ) {
            const start = Math.floor(
              cue.trim * buf.sampleRate + j * stride + i,
            );
            a = Math.max(
              a,
              Math.abs(data[cue.loop ? start % data.length : start] || 0),
            );
          }
          const h = Math.min(31, 1 + a * cue.volume * 230);
          g.fillRect(j, 32 - h, 2, h * 2);
        }
      })
      .catch(() => {})
      .finally(() => ctx.close());
    return () => {
      cancel = true;
    };
  }, [src, cue]);
  return <canvas className="wave" ref={canvas} width={2160} height={64} />;
}
type Props = {
  p: Project;
  i: number;
  time: number;
  selected: string;
  select: (id: string) => void;
  seek: (t: number) => void;
  edit: (doc: Project, group?: boolean) => void;
  add: () => void;
  solo: string;
  setSolo: (id: string) => void;
};
export function Timeline({
  p,
  i,
  time,
  selected,
  select,
  seek,
  edit,
  add,
  solo,
  setSolo,
}: Props) {
  const [zoom, setZoom] = useState(1),
    [snap, toggle] = useState(true),
    [mini, collapse] = useState(false);
  const ruler = useRef<HTMLDivElement>(null),
    s = p.scenes[i],
    duration = lengthOf(p);
  const pos = (t: number) => (100 * t) / duration + "%";
  const count = Math.max(...p.scenes.map((a) => a.layers.length));
  const t0 = startOf(p, i),
    active = s.layers.find((l) => l.id === selected),
    audio = p.audio.find((c) => c.id === selected);
  const step =
    [0.1, 0.25, 0.5, 1, 2, 3, 5, 10, 15, 30, 60, 120, 300, 600].find(
      (k) => duration / zoom / k <= 14,
    ) ?? 600;
  function at(e: PointerEvent) {
    const rect = ruler.current!.getBoundingClientRect();
    let t = Math.max(
      0,
      Math.min(duration, (duration * (e.clientX - rect.left)) / rect.width),
    );
    if (snap) {
      const pt = [...p.markers, ...p.scenes.map((_, j) => startOf(p, j))].find(
        (v) => Math.abs(v - t) < (duration * 6) / rect.width,
      );
      if (pt !== undefined) t = pt;
    }
    seek(t);
  }
  const patch = (layers: Layer[]) =>
    edit({
      ...p,
      scenes: p.scenes.map((a) => (a === s ? { ...s, layers } : a)),
    });
  function remove() {
    if (audio) edit({ ...p, audio: p.audio.filter((c) => c !== audio) });
    else if (active) patch(s.layers.filter((l) => l !== active));
    else if (p.scenes.length > 1) {
      edit({
        ...p,
        scenes: p.scenes.filter((a) => a !== s),
        audio: p.audio.filter((c) => c.scene !== s.id),
      });
      seek(Math.max(0, t0 - 0.01));
    } else return notice("Keep at least one scene.");
    select("");
  }
  function duplicate(split = false) {
    if (!split && active) {
      const copy = { ...active, name: active.name + " copy", id: uid() };
      patch([...s.layers, copy]);
      select(copy.id);
      return;
    }
    if (!split && audio) {
      const copy = { ...audio, id: uid(), name: audio.name + " copy" };
      edit({ ...p, audio: [...p.audio, copy] });
      select(copy.id);
      return;
    }
    const a = cloneScene(s, split ? s.name + " II" : undefined),
      scenes = [...p.scenes],
      cut = +(time - t0).toFixed(3);
    if (split) {
      if (cut < 0.1 || cut > s.duration - 0.1)
        return notice("Move the playhead inside a scene to split it.");
      scenes[i] = {
        ...s,
        duration: cut,
        dialogue: s.dialogue.filter((l) => l.start < cut),
      };
      a.duration = s.duration - cut;
      a.transition = "Cut";
      a.dialogue = a.dialogue
        .filter((l) => l.start >= cut)
        .map((l) => ({ ...l, start: l.start - cut }));
    }
    scenes.splice(i + 1, 0, a);
    const cues = split
      ? p.audio
      : p.audio.concat(
          p.audio
            .filter((c) => c.scene === s.id)
            .map((c) => ({ ...c, id: uid(), scene: a.id })),
        );
    edit({ ...p, scenes, audio: cues });
    seek(t0 + scenes[i].duration);
    select("");
  }
  function trim(e: PointerEvent, j: number) {
    e.stopPropagation();
    const x = e.clientX,
      unit = duration / ruler.current!.getBoundingClientRect().width;
    const move = (ev: globalThis.PointerEvent) => {
      const scenes = [...p.scenes],
        d = scenes[j].duration + (ev.clientX - x) * unit;
      scenes[j] = {
        ...scenes[j],
        duration: Math.min(
          3600,
          Math.max(0.1, snap ? Math.round(d * 4) / 4 : +d.toFixed(2)),
        ),
      };
      edit({ ...p, scenes }, true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => window.removeEventListener("pointermove", move),
      { once: true },
    );
  }
  return (
    <section className={"timeline" + (mini ? " mini" : "")}>
      <div className="tools row">
        <b>Timeline</b>
        <Icon title="Collapse tracks" onClick={() => collapse(!mini)}>
          <ChevronsUpDown />
        </Icon>
        <i />
        <Icon title="Split scene at playhead" onClick={() => duplicate(true)}>
          <Scissors />
        </Icon>
        <Icon title="Duplicate selection" onClick={() => duplicate()}>
          <CopyPlus />
        </Icon>
        <Icon title="Delete selection" onClick={remove}>
          <Trash2 />
        </Icon>
        <i />
        <Icon
          title="Snap to scene edges and markers"
          className={snap ? "on" : ""}
          onClick={() => toggle(!snap)}
        >
          <Magnet />
        </Icon>
        <Icon
          title="Add or remove marker"
          onClick={() =>
            edit({
              ...p,
              markers: p.markers.includes(time)
                ? p.markers.filter((a) => a !== time)
                : [...p.markers, time],
            })
          }
        >
          <BookmarkPlus />
        </Icon>
        <span className="grow" />
        <Icon title="Zoom out" onClick={() => setZoom(Math.max(1, zoom - 0.5))}>
          <Minus />
        </Icon>
        <input
          aria-label="Timeline zoom"
          type="range"
          min={1}
          max={6}
          step={0.25}
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        />
        <Icon title="Zoom in" onClick={() => setZoom(Math.min(6, zoom + 0.5))}>
          <Plus />
        </Icon>
        <i />
        <Icon title="Fit timeline" onClick={() => setZoom(1)}>
          <Maximize />
        </Icon>
      </div>
      {!mini && (
        <div className="track-scroll">
          <div
            className="tracks"
            style={{
              width:
                "calc(" + zoom * 100 + "% - var(--track) * " + (zoom - 1) + ")",
            }}
          >
            <div className="lane">
              <div className="track-label">
                <button onClick={add}>
                  <Plus size={14} /> Add layer
                </button>
              </div>
              <div
                className="ruler"
                ref={ruler}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  at(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons) at(e);
                }}
              >
                {Array.from({ length: Math.ceil(duration / step) }, (_, n) => (
                  <span
                    key={n}
                    style={{ left: pos(n * step), width: pos(step) }}
                  >
                    {step < 1 ? (n * step).toFixed(2) : clock(n * step)}
                  </span>
                ))}
                {p.markers.map((m) => (
                  <button
                    key={m}
                    className="marker"
                    style={{ left: pos(m) }}
                    title="Seek to marker"
                    onClick={() => seek(m)}
                  />
                ))}
              </div>
            </div>
            <div className="lane">
              <div className="track-label">
                <Clapperboard />
                Scenes
                <span className="grow" />
                <small>{p.scenes.length}</small>
              </div>
              <div className="strip" onPointerDown={at}>
                {p.scenes.map((a, j) => (
                  <button
                    key={a.id}
                    className={
                      "clip sceneclip " + (j === i && !selected ? "chosen" : "")
                    }
                    style={{ width: pos(a.duration), left: pos(startOf(p, j)) }}
                    onClick={() => select("")}
                  >
                    <Clapperboard />
                    {a.name}
                    <span className="trim" onPointerDown={(e) => trim(e, j)} />
                  </button>
                ))}
              </div>
            </div>
            {Array.from({ length: count }, (_, k) => {
              const item = s.layers.at(-1 - k),
                Symbol = item ? layerIcon(item) : Layers;
              return (
                <div className={"lane tone" + (k % 3)} key={k}>
                  <div className="track-label">
                    <Symbol />
                    <span className="ell">
                      {item?.name.split(" · ")[0] || "Layer " + (k + 1)}
                    </span>
                    <span className="grow" />
                    {item && (
                      <Icon
                        title="Toggle visibility"
                        onClick={() =>
                          patch(
                            s.layers.map((l) =>
                              l === item ? { ...l, hidden: !l.hidden } : l,
                            ),
                          )
                        }
                      >
                        {item.hidden ? <EyeOff /> : <Eye />}
                      </Icon>
                    )}
                  </div>
                  <div className="strip" onPointerDown={at}>
                    {p.scenes.map((a, j) => {
                      const l = a.layers.at(-1 - k);
                      if (!l) return null;
                      const Mark = layerIcon(l);
                      return (
                        <button
                          key={l.id}
                          className={
                            "clip " +
                            (selected === l.id ? "chosen" : "") +
                            (l.hidden ? " dim" : "")
                          }
                          style={{
                            left: pos(startOf(p, j)),
                            width: pos(a.duration),
                          }}
                          onClick={() => select(l.id)}
                        >
                          <Mark />
                          {l.name}
                          {l.motion && <small>◇</small>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {p.audio.map((c) => (
              <div className="lane toneAudio" key={c.id}>
                <div className="track-label">
                  <Music2 />
                  <span className="ell">{c.name}</span>
                  <span className="grow" />
                  <Icon
                    title="Solo"
                    className={solo === c.id ? "on" : ""}
                    onClick={() => setSolo(solo === c.id ? "" : c.id)}
                  >
                    <AudioLines />
                  </Icon>
                  <Icon
                    title="Mute track"
                    onClick={() =>
                      edit({
                        ...p,
                        audio: p.audio.map((a) =>
                          a === c ? { ...a, muted: !a.muted } : a,
                        ),
                      })
                    }
                  >
                    {c.muted ? <VolumeX /> : <Volume2 />}
                  </Icon>
                </div>
                <div className="strip" onPointerDown={at}>
                  <button
                    className={
                      "clip audioClip " +
                      (selected === c.id ? "chosen" : "") +
                      (c.muted ? " dim" : "")
                    }
                    style={{
                      left: pos(offset(p, c)),
                      width: pos(
                        Math.max(
                          0,
                          Math.min(c.duration, duration - offset(p, c)),
                        ),
                      ),
                    }}
                    onClick={() => select(c.id)}
                  >
                    <Wave cue={c} />
                  </button>
                </div>
              </div>
            ))}
            <div className="needle-wrap">
              <div className="needle" style={{ left: pos(time) }} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
