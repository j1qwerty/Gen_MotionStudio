import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import {
  PanelsTopLeft,
  CodeXml,
  WandSparkles,
  ChevronDown,
  Undo2,
  Redo2,
  Settings,
  History,
  ArrowUpFromLine,
  CloudCheck,
  Save,
  CircleAlert,
  Clapperboard,
  UsersRound,
  Orbit,
  Sparkles,
  Image,
  Paintbrush,
  Palette,
  AudioLines,
  MessagesSquare,
  FolderOpen,
  FileCode2,
  Plus,
  Ellipsis,
  CopyPlus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Repeat2,
  Volume2,
  VolumeX,
  Fullscreen,
  Grid2X2,
  Scan,
  X,
  Type,
  Square,
  Circle,
  Layers,
  LibraryBig,
  Film,
  Monitor,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PencilLine,
  Music2,
  SwatchBook,
  Frame,
  Clock3,
  ChevronRight,
} from "lucide-react";
import {
  type Project,
  type Scene,
  type Asset,
  type Layer,
  type ElementKind,
  type LibraryElement,
  lengthOf,
  startOf,
  layer,
  clock,
} from "./model";
import { blankScene, cloneScene, codeLayer, cue, place } from "./project";
import { api, notice } from "./ui";
import { Modal, Icon, tc } from "./components";
import { useProject } from "./useProject";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { Automation } from "./Workbench";
import { Preview, Sound } from "./Preview";
import { Library } from "./Library";
import { AISettings } from "./AI";
import { Dialogs } from "./Dialogs";
import "./style.css";

const nav = [
  ["scenes", "Scenes", Clapperboard],
  ["character", "Characters", UsersRound],
  ["animation", "Animations", Orbit],
  ["effect", "Effects", Sparkles],
  ["background", "Backgrounds", Image],
  ["style", "Art styles", Paintbrush],
  ["palette", "Palettes", Palette],
  ["sound", "Sounds", AudioLines],
  ["dialogue", "Dialogue", MessagesSquare],
  ["snippet", "Snippets", FileCode2],
  ["media", "Media", FolderOpen],
] as const;
function App() {
  const { p, edit, open, undo, canUndo, canRedo, save, status, ready } =
    useProject();
  const [page, go] = useState("scenes"),
    [tab, inspect] = useState("Properties"),
    [modal, show] = useState(""),
    [message, inform] = useState("");
  const [id, pick] = useState(""),
    [playhead, setTime] = useState(1.5),
    [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [loop, repeat] = useState(false),
    [solo, setSolo] = useState("");
  const [safe, guides] = useState(false),
    [grid, setGrid] = useState(false),
    [zoom, scale] = useState(1),
    [focus, expand] = useState(false),
    [left, hideLeft] = useState(false),
    [right, hideRight] = useState(false);
  const [draft, preview] = useState<Project | null>(null),
    [auto, automate] = useState(false),
    [menu, menuAt] = useState(0);
  const duration = lengthOf(p),
    time = Math.max(0, Math.min(playhead, duration)),
    i = Math.max(
      0,
      p.scenes.findLastIndex((_, k) => startOf(p, k) <= time + 0.000001),
    ),
    s = p.scenes[i],
    local = time - startOf(p, i);
  const displayed = draft ?? p,
    shot = displayed.scenes[i] || displayed.scenes[0];
  const mode = auto
    ? "Automate"
    : tab === "Properties"
      ? "Studio"
      : "Motion Code";
  const seek = (n: number) => {
    play(false);
    setTime(n);
  };
  const select = (key: string) => {
    pick(key);
    hideRight(false);
    preview(null);
  };
  const settings = () => show("AI settings");
  const choose = (j: number) => {
    seek(startOf(p, j));
    select("");
  };
  const browse = (key: string) => {
    play(false);
    preview(null);
    if (key === "media") {
      show("Media");
      return;
    }
    if (key === "scenes" && page === "scenes") {
      go("scene");
      return;
    }
    go(key);
  };
  useEffect(() => {
    if (!ready) return;
    const previous = localStorage.getItem("astra:mode:" + p.id);
    switchMode(
      previous ||
        (p.mode === "video"
          ? "Automate"
          : p.mode === "code"
            ? "Motion Code"
            : "Studio"),
      false,
    );
  }, [p.id, ready]);
  function switchMode(name: string, persist = true) {
    if (persist) localStorage.setItem("astra:mode:" + p.id, name);
    preview(null);
    go("scenes");
    play(false);
    automate(name === "Automate");
    hideRight(false);
    inspect(name === "Motion Code" ? "Code" : "Properties");
  }
  function insert(e: LibraryElement) {
    try {
      const { doc, index, focus } = place(p, i, id, e, page === "background");
      api("validate", doc)
        .then(() => {
          edit(doc);
          go("scenes");
          select(focus);
          seek(
            startOf(doc, index) + Math.min(0.8, doc.scenes[index].duration / 2),
          );
          inspect(mode === "Motion Code" ? "Code" : "Properties");
          notice(e.name + " added to " + doc.scenes[index].name);
        })
        .catch(notice);
    } catch (e) {
      notice(e);
    }
  }
  function close() {
    if (modal === "AI settings") window.dispatchEvent(new Event("connections"));
    show("");
  }
  function addScene(
    a = blankScene("Scene " + (p.scenes.length + 1)),
    at = i + 1,
  ) {
    const scenes = [...p.scenes];
    scenes.splice(at, 0, a);
    edit({ ...p, scenes });
    select("");
    seek(startOf({ ...p, scenes }, at));
    close();
  }
  function move(j: number, k: number) {
    const scenes = [...p.scenes];
    scenes.splice(k, 0, ...scenes.splice(j, 1));
    edit({ ...p, scenes });
    seek(startOf({ ...p, scenes }, k) + Math.min(0.8, scenes[k].duration / 2));
    select("");
    close();
  }
  function addLayer(l: Layer) {
    const scenes = [...p.scenes];
    scenes[i] = { ...s, layers: [...s.layers, l] };
    edit({ ...p, scenes });
    select(l.id);
    inspect(l.code ? "Code" : "Properties");
    go("scenes");
    close();
  }
  function addMedia(a: Asset) {
    if (a.kind === "audio") {
      const c = {
        ...cue(a.name, s.id, s.duration),
        src: a.src,
        prompt: { instructions: a.prompt },
      };
      edit({ ...p, audio: [...p.audio, c] });
      select(c.id);
      close();
      go("scenes");
      inspect("Properties");
    } else addLayer({ ...layer(a.kind, a.src, a.name), size: 50 });
  }
  function toggle() {
    if (time >= duration) setTime(0);
    play((v) => !v);
  }
  useEffect(() => {
    if (!playing) return;
    let tick = 0;
    const begin = performance.now(),
      start = time;
    const frame = (now: number) => {
      const t = start + (now - begin) / 1000;
      if (t >= duration && !loop) {
        seek(duration);
        return;
      }
      setTime(t % duration);
      tick = requestAnimationFrame(frame);
    };
    tick = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(tick);
  }, [playing, duration, loop]);
  useEffect(() => {
    if (modal) play(false);
  }, [modal]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => inform(""), 4000);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    const onNotice = (e: Event) => inform((e as CustomEvent).detail);
    window.addEventListener("notice", onNotice);
    return () => window.removeEventListener("notice", onNotice);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        modal ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)))
      )
        return;
      if (e.key === "Escape") {
        expand(false);
        if (page !== "scenes") go("scenes");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        void save().catch(() => {});
        return;
      }
      if (page !== "scenes" || auto) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(!e.shiftKey);
      }
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        seek(
          Math.min(
            duration,
            Math.max(0, time + (e.key === "ArrowLeft" ? -1 : 1) / p.fps),
          ),
        );
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const sceneMenu = p.scenes[menu] || s;
  const studio = page === "scenes" && !auto;
  return (
    <div className={"app" + (focus ? " focused" : "")}>
      <header className="top">
        <div className="brand">
          <img src="/mark.svg" />
          MotionStudio
        </div>
        <i />
        <button
          className="project plain"
          onClick={() => show("Projects")}
          title="Open project library"
        >
          <span className="ell">{p.name}</span>
          <ChevronDown />
        </button>
        <Icon
          title={status + " · Save project (Ctrl+S)"}
          className="save"
          onClick={() => save().catch(() => {})}
        >
          {status === "Saved" ? (
            <CloudCheck />
          ) : status === "Save failed" ? (
            <CircleAlert />
          ) : (
            <Save />
          )}
        </Icon>
        <div className="modes">
          {(["Studio", "Motion Code", "Automate"] as const).map((label, k) => {
            const Mark = [PanelsTopLeft, CodeXml, WandSparkles][k];
            return (
              <button
                key={label}
                className={label === mode ? "active" : ""}
                onClick={() => switchMode(label)}
              >
                <Mark />
                {label}
              </button>
            );
          })}
        </div>
        <span className="grow" />
        <Icon title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => undo()}>
          <Undo2 />
        </Icon>
        <Icon
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={() => undo(false)}
        >
          <Redo2 />
        </Icon>
        <i />
        <Icon title="History" onClick={() => show("History")}>
          <History />
        </Icon>
        <Icon title="Settings" onClick={() => show("Settings")}>
          <Settings />
        </Icon>
        <button className="primary export" onClick={() => show("Export")}>
          <ArrowUpFromLine />
          Export
        </button>
      </header>
      <nav className="rail">
        {nav.map(([key, name, Mark]) => (
          <button
            className={
              key === page || (page === "scene" && key === "scenes")
                ? "active"
                : ""
            }
            key={key}
            title={key === "scenes" ? "Scenes and templates" : name}
            onClick={() => browse(key)}
          >
            <Mark />
            {name}
          </button>
        ))}
      </nav>
      {studio ? (
        <main
          className={
            "studio" +
            (tab !== "Properties" ? " coding" : "") +
            (left ? " noLeft" : "") +
            (right ? " noRight" : "")
          }
        >
          {!left && (
            <aside className="scenes">
              <div className="panel-title row">
                <h2>Scenes</h2>
                <small>{p.scenes.length}</small>
                <span className="grow" />
                <Icon title="Scene library" onClick={() => go("scene")}>
                  <LibraryBig />
                </Icon>
                <Icon title="Add scene" onClick={() => addScene()}>
                  <Plus />
                </Icon>
              </div>
              <div className="scene-scroll">
                {p.scenes.map((a, j) => (
                  <div
                    className={"shot " + (j === i ? "chosen" : "")}
                    key={a.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("scene", a.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const from = p.scenes.findIndex(
                        (a) => a.id === e.dataTransfer.getData("scene"),
                      );
                      if (from !== -1) move(from, j);
                    }}
                  >
                    <button
                      className="thumb"
                      title={"Open " + a.name}
                      onClick={() => {
                        choose(j);
                        seek(startOf(p, j) + Math.min(1.5, a.duration / 2));
                      }}
                    >
                      <Preview
                        p={p}
                        s={a}
                        time={Math.min(1.5, a.duration / 2)}
                        thumbnail
                      />
                      <span>{clock(a.duration)}</span>
                    </button>
                    <div className="row">
                      <button
                        className="plain sceneName"
                        onClick={() => choose(j)}
                      >
                        <span>{String(j + 1).padStart(2, "0")}</span>
                        <b className="ell">{a.name}</b>
                      </button>
                      <span className="grow" />
                      <Icon
                        title={"Options for " + a.name}
                        onClick={() => {
                          menuAt(j);
                          show("Scene options");
                        }}
                      >
                        <Ellipsis />
                      </Icon>
                    </div>
                  </div>
                ))}
                <button className="dashed" onClick={() => addScene()}>
                  <Plus />
                  New scene
                </button>
              </div>
            </aside>
          )}
          <section className="monitor">
            <div className="monitor-bar row">
              <Icon title="Toggle scenes" onClick={() => hideLeft(!left)}>
                {left ? <PanelLeftOpen /> : <PanelLeftClose />}
              </Icon>
              <span className="ell">
                {draft ? "Review · " : ""}
                {shot.name}
              </span>
              <span className="grow" />
              <button
                className="plain resolution"
                title="Project settings"
                onClick={() => show("Project settings")}
              >
                {p.width} × {p.height} <span>·</span> {p.fps} fps{" "}
                <ChevronDown />
              </button>
              <i />
              <Icon
                title="Safe areas"
                className={safe ? "on" : ""}
                onClick={() => guides(!safe)}
              >
                <Scan />
              </Icon>
              <Icon
                title="Show grid"
                className={grid ? "on" : ""}
                onClick={() => setGrid(!grid)}
              >
                <Grid2X2 />
              </Icon>
              <Icon title="Toggle inspector" onClick={() => hideRight(!right)}>
                {right ? <PanelRightOpen /> : <PanelRightClose />}
              </Icon>
            </div>
            <div className="viewport">
              <div
                className="stage"
                style={{
                  width:
                    "min(100cqw, " +
                    (100 * displayed.width) / displayed.height +
                    "cqh)",
                  transform: "scale(" + zoom + ")",
                }}
              >
                <Preview
                  p={displayed}
                  s={shot}
                  time={local}
                  playing={playing}
                  safe={safe}
                  selected={id}
                  select={!draft && tab === "Properties" ? select : undefined}
                  position={(key, x, y) => {
                    const a = {
                      ...s,
                      layers: s.layers.map((l) =>
                        l.id === key
                          ? {
                              ...l,
                              x: Math.min(300, Math.max(-200, x)),
                              y: Math.min(300, Math.max(-200, y)),
                            }
                          : l,
                      ),
                    };
                    edit(
                      { ...p, scenes: p.scenes.map((x) => (x === s ? a : x)) },
                      true,
                    );
                  }}
                />
                {grid && <div className="gridlines" />}
              </div>
            </div>
            <div className="transport row">
              <span className="timecode">
                {tc(time, p.fps)} <span>/ {tc(duration, p.fps)}</span>
              </span>
              <div className="playback row">
                <Icon
                  title="Loop video"
                  className={loop ? "on" : ""}
                  onClick={() => repeat(!loop)}
                >
                  <Repeat2 />
                </Icon>
                <Icon
                  title="Previous scene"
                  onClick={() => choose(Math.max(0, local > 1 ? i : i - 1))}
                >
                  <SkipBack fill="currentColor" />
                </Icon>
                <Icon
                  title={playing ? "Pause" : "Play"}
                  className="play"
                  onClick={toggle}
                >
                  {playing ? (
                    <Pause fill="currentColor" />
                  ) : (
                    <Play fill="currentColor" />
                  )}
                </Icon>
                <Icon
                  title="Next scene"
                  onClick={() => choose(Math.min(i + 1, p.scenes.length - 1))}
                >
                  <SkipForward fill="currentColor" />
                </Icon>
                <Icon
                  title="Mute preview"
                  className={muted ? "on" : ""}
                  onClick={() => mute(!muted)}
                >
                  {muted ? <VolumeX /> : <Volume2 />}
                </Icon>
              </div>
              <span className="grow" />
              <select
                aria-label="Preview zoom"
                value={zoom}
                onChange={(e) => scale(+e.target.value)}
              >
                <option value={1}>Fit</option>
                <option value={0.5}>50%</option>
                <option value={0.75}>75%</option>
                <option value={1.25}>125%</option>
                <option value={1.5}>150%</option>
                <option value={2}>200%</option>
              </select>
              <Icon
                title={focus ? "Exit fullscreen" : "Fullscreen preview"}
                onClick={() => expand(!focus)}
              >
                {focus ? <X /> : <Fullscreen />}
              </Icon>
            </div>
            {displayed.audio.map((c) => (
              <Sound
                key={c.id}
                p={displayed}
                c={c}
                time={time}
                playing={playing && !muted && (!solo || solo === c.id)}
              />
            ))}
          </section>
          {!right && (
            <Inspector
              p={p}
              i={i}
              id={id}
              edit={edit}
              select={select}
              add={() => show("Insert")}
              tab={tab}
              setTab={inspect}
              preview={preview}
              settings={settings}
              browse={browse}
            />
          )}
          <Timeline
            {...{ p, i, time, seek, select, edit, solo, setSolo }}
            selected={id}
            add={() => show("Insert")}
          />
        </main>
      ) : page !== "scenes" ? (
        <Library
          key={page}
          kind={(page === "background" ? "snippet" : page) as ElementKind}
          project={p}
          scene={s}
          openSettings={settings}
          insert={insert}
          notify={notice}
          background={page === "background"}
          video={auto}
        />
      ) : (
        <Automation
          p={p}
          i={i}
          apply={(doc) => {
            edit(doc);
            switchMode("Studio");
          }}
          openSettings={settings}
          selectScene={choose}
          browse={() => show("Select elements")}
        />
      )}
      {modal && (
        <Modal name={modal} close={close}>
          {modal === "AI settings" ? (
            <AISettings />
          ) : modal === "Settings" ? (
            <div className="choice">
              <button onClick={() => show("Project settings")}>
                <SlidersHorizontal />
                Project settings
              </button>
              <button onClick={settings}>
                <WandSparkles />
                AI providers & CLI tools
              </button>
              <button onClick={() => show("Projects")}>
                <FolderOpen />
                Project library
              </button>
            </div>
          ) : modal === "Scene options" ? (
            <div className="choice">
              <button
                onClick={() => {
                  choose(menu);
                  inspect("Properties");
                  close();
                }}
              >
                <PencilLine />
                Edit scene
              </button>
              <button onClick={() => addScene(cloneScene(sceneMenu), menu + 1)}>
                <CopyPlus />
                Duplicate
              </button>
              <button disabled={!menu} onClick={() => move(menu, menu - 1)}>
                <ArrowUp />
                Move earlier
              </button>
              <button
                disabled={menu === p.scenes.length - 1}
                onClick={() => move(menu, menu + 1)}
              >
                <ArrowDown />
                Move later
              </button>
              <button
                disabled={p.scenes.length === 1}
                onClick={() => {
                  edit({
                    ...p,
                    scenes: p.scenes.filter((a) => a !== sceneMenu),
                    audio: p.audio.filter((c) => c.scene !== sceneMenu.id),
                  });
                  choose(Math.max(0, menu - 1));
                  close();
                }}
              >
                <Trash2 />
                Delete
              </button>
            </div>
          ) : modal === "Insert" || modal === "Select elements" ? (
            <div className="choice">
              {!auto && (
                <>
                  <button
                    onClick={() =>
                      addLayer(
                        codeLayer(
                          "Motion layer",
                          'def draw(canvas, t, progress, scene, api):\n    api.circle(640, 360, 80 + 28 * progress, "#ff763d")',
                        ),
                      )
                    }
                  >
                    <CodeXml />
                    Motion code
                  </button>
                  {(["text", "circle", "box"] as const).map((type, k) => {
                    const Mark = [Type, Circle, Square][k];
                    return (
                      <button key={type} onClick={() => addLayer(layer(type))}>
                        <Mark />
                        {["Text", "Circle", "Rectangle"][k]}
                      </button>
                    );
                  })}
                </>
              )}
              {nav.map(([key, label, Mark]) => (
                <button
                  key={key}
                  onClick={() => {
                    close();
                    browse(key === "scenes" ? "scene" : key);
                  }}
                >
                  <Mark />
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <Dialogs
              mode={modal}
              close={close}
              p={p}
              s={s}
              edit={edit}
              save={() => save()}
              open={(doc, exists) => {
                open(doc, exists)
                  .then(() => {
                    seek(0);
                    select("");
                    setSolo("");
                    close();
                  })
                  .catch(notice);
              }}
              notify={notice}
              insertAsset={addMedia}
            />
          )}
        </Modal>
      )}
      {message && (
        <button className="toast" role="status" onClick={() => inform("")}>
          {message}
          <X />
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
