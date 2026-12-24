import {scripted,useSound} from './program'
import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Trash2,
  Scissors,
  Magnet,
  Flag,
  ZoomIn,
  ZoomOut,
  Maximize,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  Volume2,
  VolumeX,
  Music2,
  Clapperboard,
  Plus,
  AudioLines,
  SquareDashed,
  Monitor,
  ChevronDown,
  Minimize,
  Expand,
  Diamond,
  BookmarkPlus,
  Captions,
} from "lucide-react";
import { useStudio } from "./studio";
import { lengthOf, startOf, clock, type Cue, uid, layer } from "./model";
import { B, Pop, notice } from "./ui";
import { Preview, Sound, offset } from "./Preview";
import { cloneScene } from "./Inspector";
import { placeIntoProject } from "./Library";
export function Stage({
  loop,
  toggle,
  muted,
  mute,
}: {
  loop: boolean;
  toggle: () => void;
  muted: boolean;
  mute: () => void;
}) {
  const { p, s, i, l, playing, play, seek, time, select, change, open, solo } =
    useStudio();
  const [safe, guide] = useState(false),
    [zoom, set] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const total = lengthOf(p),
    local = time - startOf(p, i);
  const [full, expand] = useState(false);
  useEffect(() => {
    const fn = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fn);
    return () => document.removeEventListener("fullscreenchange", fn);
  }, []);
  return (
    <div className="stage" ref={stage}>
      <div className="stageTop row">
        <B className="subtle" onClick={() => open("settings")}>
          <Monitor />
          {p.width === p.height
            ? "1:1"
            : p.width > p.height
              ? "16:9"
              : "9:16"}{" "}
          <span className="dot">·</span> {Math.min(p.height, p.width)}p{" "}
          <ChevronDown />
        </B>
        <span className="grow" />
        <B
          tip="Safe areas"
          className={safe ? "active" : ""}
          onClick={() => guide(!safe)}
        >
          <SquareDashed />
        </B>
        <Pop
          label="Preview zoom"
          trigger={
            <>
              {zoom === 1 ? "Fit" : Math.round(zoom * 100) + "%"}
              <ChevronDown />
            </>
          }
        >
          {[0.5, 0.75, 1, 1.25, 1.5].map((z) => (
            <B key={z} onClick={() => set(z)}>
              {z === 1 ? "Fit" : z * 100 + "%"}
            </B>
          ))}
        </Pop>
        <B
          tip={full ? "Exit fullscreen" : "Fullscreen"}
          onClick={() =>
            full
              ? document.exitFullscreen()
              : stage.current?.requestFullscreen()
          }
        >
          {full ? <Minimize /> : <Maximize />}
        </B>
      </div>
      <div className="viewport">
        <div
          className="canvasWrap"
          style={{
            width: "min(100cqw, " + (100 * p.width) / p.height + "cqh)",
            transform: "scale(" + zoom + ")",
          }}
        >
          <Preview
            p={p}
            s={s}
            time={local}
            playing={playing}
            safe={safe}
            selected={l?.id}
            select={(id) => {
              if (id) play(false);
              select(id);
            }}
            position={(id, x, y) =>
              change(
                {
                  x: Math.max(0, Math.min(x, 100)),
                  y: Math.max(0, Math.min(y, 100)),
                },
                id,
              )
            }
          />
        </div>
      </div>
      <div className="transport row">
        <div className="time">
          <b>
            {clock(time)}.
            {String(Math.floor(time * 100) % 100).padStart(2, "0")}
          </b>
          <span>/</span>
          {clock(total)}.
          {String(Math.round(total * 100) % 100).padStart(2, "0")}
        </div>
        <div className="controls row">
          <B
            tip="Previous scene"
            onClick={() =>
              seek(startOf(p, local > 0.25 ? i : Math.max(0, i - 1)))
            }
          >
            <SkipBack fill="currentColor" />
          </B>
          <B
            className="play"
            tip={playing ? "Pause (Space)" : "Play (Space)"}
            onClick={() => play(!playing)}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </B>
          <B tip="Next scene" onClick={() => seek(startOf(p, i + 1))}>
            <SkipForward fill="currentColor" />
          </B>
        </div>
        <div className="row end">
          <B
            tip="Loop playback"
            className={loop ? "active" : ""}
            onClick={toggle}
          >
            <Repeat2 />
          </B>
          <B tip={muted ? "Unmute preview" : "Mute preview"} onClick={mute}>
            {muted ? <VolumeX /> : <Volume2 />}
          </B>
        </div>
      </div>
      {p.audio
        .filter((a) => a.src||a.code)
        .map((c) => (
          <Sound
            key={c.id}
            p={p}
            c={c}
            playing={playing && !muted && (!solo||c.id===solo)}
            time={time}
          />
        ))}
    </div>
  );
}
function Wave({ c }: { c: Cue }) {
  const source=useSound(c);
  const [peaks, set] = useState<number[]>([]);
  useEffect(() => {
    let active = true;
    if (source === "/art/horizon.wav")
      fetch("/art/peaks.json")
        .then((r) => r.json())
        .then((a) => {
          if (active) set(a);
        })
        .catch(() => {});
    else if (source)
      fetch(source)
        .then((r) => {
          if (Number(r.headers.get("content-length")) > 32000000) throw Error();
          return r.arrayBuffer();
        })
        .then(async (data) => {
          const ctx = new AudioContext();
          try {
            const buffer = await ctx.decodeAudioData(data),
              channel = buffer.getChannelData(0),
              step = Math.max(1, Math.floor(channel.length / 900));
            if (active)
              set(
                Array.from({ length: 900 }, (_, i) => {
                  let v = 0;
                  for (let n = 0; n < step; n += 10)
                    v = Math.max(v, Math.abs(channel[i * step + n] || 0));
                  return 96 * v;
                }),
              );
          } finally {
            ctx.close();
          }
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [source]);
  return (
    <svg
      className="wave"
      preserveAspectRatio="none"
      viewBox={"0 -50 " + (peaks.length || 1) + " 100"}
    >
      <path
        d={peaks
          .map((v, i) => "M" + i + " " + -v * 0.58 + "v" + v * 1.16)
          .join(" ")}
      />
    </svg>
  );
}
export function Timeline() {
  const { p, i, s, edit, scene, addScene, remove, seek, time, show, setFocus, solo, setSolo, select, ...studio } =
    useStudio();
  const [zoom, setZoom] = useState(1),
    [snap, setSnap] = useState(true);
  const total = lengthOf(p),
    local = time - startOf(p, i),
    delta =
      [0.5, 1, 2, 3, 5, 10, 15, 30, 60, 120, 300, 600].find(
        (d) => total / zoom / d < 17,
      ) ?? 1000;
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = track.current,
      box = target?.parentElement;
    if (!target || !box) return;
    const pos = (target.offsetWidth * time) / total;
    if (pos < box.scrollLeft || pos > box.scrollLeft + box.clientWidth - 12)
      box.scrollLeft = Math.max(0, pos - box.clientWidth * 0.28);
  }, [time, total, zoom]);
  const x = (t: number) => (t / total) * 100 + "%";
  function split() {
    const a = +local.toFixed(2),
      b = +(s.duration - a).toFixed(2);
    if (a < 0.5 || b < 0.5) return;
    const scenes = [...p.scenes];
    scenes.splice(
      i,
      1,
      { ...s, duration: a, dialogue:(s.dialogue||[]).filter(d=>d.start<a) },
      {
        ...cloneScene(s),
        part: "",
        dialogue:(s.dialogue||[]).filter(d=>d.start>=a).map(d=>({...d,start:d.start-a})),
        name: s.name + " II",
        duration: b,
        transition: "Cut",
      },
    );
    edit({ scenes, audio:p.audio.map(c=>c.scene===s.id&&c.start>=a?{...c,scene:scenes[i+1].id,start:c.start-a}:c) });
    seek(startOf(p, i) + a);
  }
  function scrub(clientX: number) {
    const r = track.current!.getBoundingClientRect();
    let t = ((clientX - r.x) / r.width) * total;
    if (snap) {
      const targets = [...p.markers, ...p.scenes.map((_, i) => startOf(p, i))];
      t = targets.find((a) => (Math.abs(a - t) * r.width) / total < 6) ?? t;
    }
    seek(Math.max(0, Math.min(t, total)));
  }
  function acceptDrop(ev: React.DragEvent, sceneIndex: number) {
    ev.preventDefault();
    const scene = p.scenes[sceneIndex];
    const assetText = ev.dataTransfer.getData("application/x-motionstudio-asset");
    const elementText = ev.dataTransfer.getData("application/x-motionstudio-element");
    try {
      if (assetText) {
        const asset = JSON.parse(assetText);
        if (asset.kind === "audio") {
          const cue = { id: uid(), name: asset.name, kind: "music" as const, src: asset.src, scene: scene.id, start: 0, trim: 0, duration: Math.max(1, scene.duration), volume: .8, fade: 0, loop: false, muted: false, prompt: {} };
          edit({ audio: [...p.audio, cue] });
        } else {
          const next = structuredClone(p);
          next.scenes[sceneIndex].layers.push(layer(asset.kind, asset.src, asset.name));
          edit({ scenes: next.scenes });
        }
      } else if (elementText) {
        const next = structuredClone(p);
        const target = next.scenes[sceneIndex];
        placeIntoProject(JSON.parse(elementText), { ...studio, p: next, s: target, i: sceneIndex, targetLayerId: studio.l?.id, edit: (v: any) => edit(v), addScene, select, show });
      }
      seek(startOf(p, sceneIndex));
    } catch (err) { notice(`Could not add item: ${String(err)}`); }
  }
  function cuePatch(cueId: string, patch: Partial<Cue>, mergeKey: string) {
    edit({ audio: p.audio.map((a) => a.id === cueId ? { ...a, ...patch } : a) }, mergeKey);
  }
  return (
    <section className="timeline">
      <div className="tlTools row">
        <h2>Timeline</h2>
        <span className="divider" />
        <B
          tip="Split scene at playhead"
          disabled={local < 0.5 || s.duration - local < 0.5}
          onClick={split}
        >
          <Scissors />
        </B>
        <B tip="Mark the current scene as the start of a named part" onClick={() => {
          const name = window.prompt("Part name", s.part || "Part " + (p.scenes.filter((a) => a.part).length + 1));
          if (name?.trim()) scene({ part: name.trim() });
        }}><BookmarkPlus /></B>
        <Pop label="Navigate timeline parts" trigger={<><BookmarkPlus /> Parts</>}>
          <B className="start" onClick={() => seek(0)}>Start · Scene 1</B>
          {p.scenes.map((part, n) => part.part ? <B key={part.id} className="start" onClick={() => seek(startOf(p, n))}><BookmarkPlus /> {part.part} · Scene {n + 1}</B> : null)}
          {p.scenes.every((part) => !part.part) && <small className="muted">Mark a scene as a part start to add navigation.</small>}
        </Pop>
        <B tip="Duplicate scene" onClick={() => addScene(s, i + 1)}>
          <Copy />
        </B>
        <B tip="Delete scene" disabled={p.scenes.length === 1} onClick={remove}>
          <Trash2 />
        </B>
        <span className="divider" />
        <B
          tip="Snap to scene edges and markers"
          className={snap ? "active" : ""}
          onClick={() => setSnap(!snap)}
        >
          <Magnet />
        </B>
        <B
          tip="Toggle marker"
          onClick={() =>
            edit({
              markers: p.markers.some((t) => Math.abs(t - time) < 0.03)
                ? p.markers.filter((t) => Math.abs(t - time) >= 0.03)
                : [...p.markers, time],
            })
          }
        >
          <Flag />
        </B>
        <span className="grow" />
        <B tip="Zoom out" onClick={() => setZoom(Math.max(1, zoom - 0.5))}>
          <ZoomOut />
        </B>
        <input
          type="range"
          aria-label="Timeline zoom"
          min="1"
          max="6"
          step=".25"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        />
        <B tip="Zoom in" onClick={() => setZoom(Math.min(6, zoom + 0.5))}>
          <ZoomIn />
        </B>
        <B tip="Fit timeline" onClick={() => setZoom(1)}>
          <Expand />
        </B>
      </div>
      <div className="tracks">
        <div className="legends">
          <div className="ruler" />
          <div className="trackName">
            <Clapperboard /> Scenes
            <B tip="Add scene" onClick={() => addScene()}>
              <Plus />
            </B>
          </div>
          {!!p.captionCues?.length&&<div className="trackName music">
            <B tip="Edit timed captions" onClick={()=>studio.open("voice")}><Captions/>Captions</B>
          </div>}
          {p.audio.map((c) => (
            <div className="trackName music" key={c.id}>
              <Music2 />{" "}
              {c.kind === "music"
                ? "Music"
                : c.kind === "voice"
                  ? "Voice"
                  : "Sound"}
              {p.audio.length>1&&<B tip={solo===c.id?"End solo":"Solo in preview"} className={solo===c.id?"active":""} onClick={()=>setSolo(solo===c.id?"":c.id)}>S</B>}
              <B
                tip={c.muted ? "Unmute track" : "Mute track"}
                onClick={() =>
                  edit({
                    audio: p.audio.map((a) =>
                      a === c ? { ...c, muted: !c.muted } : a,
                    ),
                  })
                }
              >
                {c.muted ? <VolumeX /> : <Volume2 />}
              </B>
            </div>
          ))}
          {!p.audio.length && (
            <B onClick={() => show("Audio")}>
              <Plus /> Audio
            </B>
          )}
        </div>
        <div className="trackScroll">
          <div
            ref={track}
            className="strip"
            style={{ width: zoom * 100 + "%" }}
          >
            <div
              className="ruler"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scrub(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons && e.currentTarget.hasPointerCapture(e.pointerId))
                  scrub(e.clientX);
              }}
            >
              {Array.from({ length: Math.ceil(total / delta) }, (_, n) => (
                <span key={n} style={{ left: x(n * delta), width: x(delta) }}>
                  {(n * delta) % 1 === 0 ? clock(n * delta) : n * delta + "s"}
                </span>
              ))}
              {p.markers.map((t) => (
                <button
                  key={t}
                  aria-label={"Go to marker " + t}
                  className="marker"
                  style={{ left: x(t) }}
                  onClick={() => seek(t)}
                >
                  <Diamond fill="currentColor" />
                </button>
              ))}
            </div>
            <div className="clips">
              {p.scenes.map((a, n) => (
                <button
                  key={a.id}
                  className={"clip " + (i === n ? "currentClip" : "")}
                  aria-label={"Seek in " + a.name}
                  style={{
                    width: x(a.duration),
                    background: a.background.startsWith("#")
                      ? a.background
                      : 'url("' + a.background + '") center / cover',
                  }}
                  onClick={(e) => scrub(e.clientX)}
                  onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-motionstudio-asset") || e.dataTransfer.types.includes("application/x-motionstudio-element")) { e.preventDefault(); e.currentTarget.classList.add("dropTarget"); } }}
                  onDragLeave={(e) => e.currentTarget.classList.remove("dropTarget")}
                  onDrop={(e) => { e.currentTarget.classList.remove("dropTarget"); acceptDrop(e, n); }}
                >
                  <span>
                    {String(n + 1).padStart(2, "0")} &nbsp;{a.name}
                  </span>
                  <em>{a.duration}s</em>
                  {a.part && <b className="partBadge" title={`Part: ${a.part}`}><BookmarkPlus /> {a.part}</b>}
                  <i
                    title="Drag to trim duration"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const el = e.currentTarget;
                      el.setPointerCapture(e.pointerId);
                      const start = e.clientX,
                        w = track.current!.getBoundingClientRect().width;
                      el.onpointermove = (ev) => {
                        if (!el.hasPointerCapture(ev.pointerId)) return;
                        const d = Math.min(
                          Math.max(.5,3600-total+a.duration),
                          Math.max(
                            0.5,
                            a.duration + ((ev.clientX - start) / w) * total,
                          ),
                        );
                        edit(
                          {
                            scenes: p.scenes.map((t) =>
                              t === a
                                ? {
                                    ...a,
                                    duration: snap
                                      ? Math.round(d * 2) / 2
                                      : +d.toFixed(2),
                                  }
                                : t,
                            ),
                          },
                          "trim",
                        );
                      };
                    }}
                  />
                </button>
              ))}
            </div>
            {!!p.captionCues?.length&&<div className="audioLane captionTrack">
              {p.captionCues.map(c=><button className="soundclip truncate" key={c.id} title={c.text}
                onClick={()=>{seek(c.start);studio.open("voice")}}
                style={{left:x(c.start),width:x(c.end-c.start)}}>{c.text}</button>)}
            </div>}
            {p.audio.map((c) => (
              <div key={c.id} className="audioLane">
                <button
                  className={"soundclip " + (c.muted || (solo && c.id!==solo) ? "muted" : "")}
                  style={{ left: x(offset(p, c)), width: x(c.duration) }}
                  onClick={() => {
                    show("Audio");
                    setFocus(c.id);
                  }}
                  onPointerDown={(ev) => {
                    if ((ev.target as HTMLElement).closest(".audioTrimHandle")) return;
                    const el = ev.currentTarget; el.setPointerCapture(ev.pointerId);
                    const x0 = ev.clientX, initial = offset(p, c), width = track.current!.getBoundingClientRect().width;
                    el.onpointermove = (move) => { if (el.hasPointerCapture(move.pointerId)) { const d = (move.clientX - x0) / width * total; cuePatch(c.id, { scene: "", start: Math.max(0, initial + d) }, "audioMove"); } };
                  }}
                >
                  <Wave c={c} />
                  <span>
                    <AudioLines />
                    {c.name}
                  </span>
                  <i className="audioTrimHandle" title="Drag to change duration" onPointerDown={(ev) => { ev.stopPropagation(); const el = ev.currentTarget; el.setPointerCapture(ev.pointerId); const x0 = ev.clientX, initial = c.duration, width = track.current!.getBoundingClientRect().width; el.onpointermove = (move) => { if (el.hasPointerCapture(move.pointerId)) cuePatch(c.id, { duration: Math.max(.1, initial + (move.clientX - x0) / width * total) }, "audioTrim"); }; }} />
                </button>
              </div>
            ))}
            <div className="playhead" style={{ left: x(time) }}>
              <i />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
