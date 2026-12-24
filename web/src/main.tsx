import { createRoot } from "react-dom/client";
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  Suspense,
  lazy,
} from "react";
import { Tooltip } from "radix-ui";
import {
  Clapperboard,
  Image as Picture,
  Type,
  Palette,
  UsersRound,
  WandSparkles,
  AudioLines,
  CodeXml,
  Settings2,
  CircleHelp,
  ChevronDown,
  ChevronRight,
  CloudCheck,
  Undo2,
  Redo2,
  History,
  Video,
  Sparkles,
  ArrowUpFromLine,
  FolderOpen,
  Search,
  Menu,
  SlidersHorizontal,
  X,
  LoaderCircle,
  CloudOff,
  FolderClosed,
  PanelLeft,
  Layers3,
  Library as LibraryIcon,
  CalendarDays,
  Mic2,
  Blocks,
  ExternalLink,
  Box,
  Bone,
  Captions,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import "./planner.css";
import { api, notice, Toast, B, Modal, send, pick } from "./ui";
import {
  type Project,
  type Scene,
  type Layer,
  type Asset,
  type Job,
  uid,
  lengthOf,
  startOf,
} from "./model";
import { Store, type Studio, type Scope } from "./studio";
import { Stage, Timeline } from "./Timeline";
import { Inspector, cloneScene } from "./Inspector";
import { Panels } from "./Panels";
import { Library as LibraryPanel } from "./Library";
import { Dialogs, applyTheme } from "./Dialogs";
const MotionLab = lazy(() => import("./MotionLab"));
const Planner = lazy(() => import("./Planner"));
const VoicePanel = lazy(() => import("./VoicePanel"));
const HyperFrames = lazy(() => import("./HyperFrames"));
const ModelStage = lazy(() => import("./ModelStage"));
const RigLab = lazy(() => import("./RigLab"));
const Transcribe = lazy(() => import("./Transcribe"));
const Workspace = lazy(() => import("./Workspace"));
const CodeMode = lazy(() => import("./CodeMode"));
const VideoMode = lazy(() => import("./VideoMode"));
applyTheme();
matchMedia("(prefers-color-scheme: light)").addEventListener(
  "change",
  applyTheme,
);
const nav = [
  ["Library", LibraryIcon],
  ["Scenes", Clapperboard],
  ["Media", Picture],
  ["Text", Type],
  ["Styles", Palette],
  ["Characters", UsersRound],
  ["Motion", WandSparkles],
  ["Audio", AudioLines],
] as const;
const tourSteps = [
  [
    "Start from the library",
    "Import media or choose a reusable element. Open Plan to write a script, add stories, or schedule generation.",
  ],
  [
    "Edit the composition",
    "Select text or artwork in the preview. Drag it to move it, then fine-tune its layer.",
  ],
  [
    "Time the cut",
    "Scrub the ruler, trim a clip at its right edge, or press Space to play.",
  ],
  [
    "Export a video",
    "Render one scene or your whole project. Find finished MP4s in Renders.",
  ],
];
function Loader() {
  const [projects, list] = useState<Project[]>([]),
    [error, fail] = useState("");
  useEffect(() => {
    api<Project[]>("projects")
      .then((items) => {
        if (!items.length)
          throw Error("No starter project was found. Check api/example.json.");
        list(items);
      })
      .catch((e) => fail(e.message));
  }, []);
  if (!projects.length)
    return (
      <main className="loader">
        <img src="/mark.svg" />
        <h2>MotionStudio</h2>
        {error ? (
          <>
            <p>{error}</p>
            <B className="primary" onClick={() => location.reload()}>
              Reconnect
            </B>
          </>
        ) : (
          <p>Opening local projects…</p>
        )}
      </main>
    );
  return (
    <Editor
      initial={
        projects.find(
          (p) => p.id === localStorage.lastProject && !p.archived,
        ) ??
        projects.find((p) => !p.archived) ??
        projects[0]
      }
      initialList={projects}
    />
  );
}
function Editor({
  initial,
  initialList,
}: {
  initial: Project;
  initialList: Project[];
}) {
  const [p, set] = useState(initial),
    [projects, list] = useState(initialList),
    [assets, media] = useState<Asset[]>([]),
    [jobs, queue] = useState<Job[]>([]),
    [health, ready] = useState({ ffmpeg: false, voices: [] as string[] });
  const [workspace, view] = useState<"edit" | "plan" | "skills">("edit");
  const [panel, pane] = useState("Library"),
    [modal, dialog] = useState(""),
    [focus, setFocus] = useState(""),
    [selected, select] = useState(""),
    [tab, drawer] = useState(""),
    [tour, step] = useState(localStorage.welcomed ? -1 : 0);
  const [time, tick] = useState(0),
    [playing, playback] = useState(false),
    [loop, repeat] = useState(false),
    [muted, mute] = useState(false);
  const [scope, target] = useState<Scope>({ group: "project" }),
    [question, ask] = useState<{ message: string; action: () => void }>();
  const [solo, setSolo] = useState("");
  const [status, saved] = useState("Saved"),
    [failure, fail] = useState("");
  const last = useRef(initial),
    current = useRef(initial),
    chain = useRef(Promise.resolve()),
    undo = useRef<Project[]>([]),
    redo = useRef<Project[]>([]),
    batch = useRef({ key: "", when: 0 });
  const total = lengthOf(p),
    i = Math.max(
      0,
      p.scenes.findLastIndex((a, n) => startOf(p, n) <= time + 0.000001),
    ),
    s = p.scenes[i],
    l = s.layers.find((a) => a.id === selected);
  const seek = (t: number) => {
    playback(false);
    drawer("");
    tick(Math.max(0, Math.min(t, total)));
    select("");
  };
  const play = (v: boolean) => {
    if (v && time >= total) tick(0);
    if (v) select("");
    playback(v);
  };
  const open = (v: string) => {
    if (v) {
      playback(false);
      drawer("");
    }
    dialog(v);
  };
  function show(v: string) {
    view("edit");
    pane(v);
    drawer("panel");
    setFocus("");
    if (innerWidth < 761 && tour >= 0) endTour();
  }
  function update(v: Project) {
    current.current = v;
    set(v);
    saved("Saving…");
    fail("");
  }
  const edit: Studio["edit"] = (patch, merge) => {
    const base = current.current,
      next = { ...base, ...patch };
    if (
      (patch.audio || patch.scenes) &&
      !patch.captionCues &&
      base.captionCues?.length
    ) {
      const shifts = new Map<string, number>();
      const absolute = (doc: Project, c: Project["audio"][number]) =>
        c.start +
        (c.scene
          ? startOf(
              doc,
              Math.max(
                0,
                doc.scenes.findIndex((a) => a.id === c.scene),
              ),
            )
          : 0);
      for (const a of base.audio) {
        if (!a.src) continue;
        const b = next.audio.find((x) => x.id === a.id && x.src === a.src);
        if (b) shifts.set(a.src, absolute(next, b) - absolute(base, a));
      }
      const removed = new Set(
        base.audio
          .filter((a) => a.src && !next.audio.some((b) => b.src === a.src))
          .map((a) => a.src),
      );
      next.captionCues = base.captionCues
        .filter((c) => !removed.has(c.audioRef))
        .map((c) => {
          const shift = Math.max(-c.start, shifts.get(c.audioRef) || 0);
          if (!shift) return c;
          return {
            ...c,
            start: c.start + shift,
            end: c.end + shift,
            words: c.words.map((w) => ({
              ...w,
              start: Math.max(0, w.start + shift),
              end: Math.max(0.001, w.end + shift),
            })),
          };
        })
        .sort((a, b) => a.start - b.start);
    }
    if (!next.scenes.length) return notice("Keep at least one scene.");
    if (
      !merge ||
      batch.current.key !== merge ||
      performance.now() - batch.current.when > 750
    ) {
      undo.current.push(base);
      if (undo.current.length > 100) undo.current.shift();
    }
    batch.current = { key: merge || "", when: performance.now() };
    redo.current = [];
    update(next);
  };
  function history(back: boolean) {
    const [from, to] = back
      ? [undo.current, redo.current]
      : [redo.current, undo.current];
    const v = from.pop();
    if (v) {
      to.push(p);
      batch.current.key = "";
      update(v);
      playback(false);
    }
  }
  function scene(patch: Partial<Scene>) {
    edit(
      { scenes: p.scenes.map((t) => (t === s ? { ...t, ...patch } : t)) },
      "scene" + s.id + Object.keys(patch)[0],
    );
  }
  const change: Studio["change"] = (patch, id = selected) => {
    edit(
      {
        scenes: p.scenes.map((t) =>
          t === s
            ? {
                ...t,
                layers: t.layers.map((a) =>
                  a.id === id ? { ...a, ...patch } : a,
                ),
              }
            : t,
        ),
      },
      "layer" + id + Object.keys(patch)[0],
    );
  };
  function add(a: Layer) {
    playback(false);
    edit({
      scenes: p.scenes.map((t) =>
        t === s ? { ...t, layers: [...t.layers, a] } : t,
      ),
    });
    select(a.id);
    drawer("inspector");
  }
  function addScene(src?: Scene, at = p.scenes.length) {
    const newScene = src
      ? cloneScene(src)
      : {
          ...s,
          part: "",
          dialogue: [],
          code: "",
          id: uid(),
          name: "Scene " + (p.scenes.length + 1),
          duration: 5,
          layers: [],
          voice: "",
          caption: "",
          prompt: "",
          transition: "Cut" as const,
        };
    if (src && p.scenes.includes(src)) newScene.name += " copy";
    const scenes = [...p.scenes];
    scenes.splice(at, 0, newScene);
    edit({ scenes });
    seek(startOf(p, at));
    if (workspace === "edit") show("Scenes");
  }
  function confirm(message: string, action: () => void) {
    ask({ message, action });
  }
  function remove() {
    if (p.scenes.length > 1)
      confirm("Delete " + s.name + " and its audio cues?", () => {
        edit({
          scenes: p.scenes.filter((t) => t !== s),
          audio: p.audio.filter((a) => a.scene !== s.id),
        });
        seek(startOf(p, Math.min(i, p.scenes.length - 2)));
      });
  }
  function assist(o?: Scope, code = false) {
    target(
      o ?? (l ? { group: "layers", id: l.id } : { group: "scenes", id: s.id }),
    );
    open(o?.script ? "python" : code ? "code" : "assist");
  }
  const refresh = useCallback(async () => {
    const [a, b] = await Promise.all([
      api<Project[]>("projects"),
      api<Asset[]>("assets"),
    ]);
    list(a);
    media(b);
  }, []);
  const updateJobs = useCallback(async () => {
    queue(await api<Job[]>("jobs"));
  }, []);
  const active = jobs.filter((a) => ["running", "queued"].includes(a.status));
  useEffect(() => {
    refresh().catch(notice);
    updateJobs().catch(notice);
    api<typeof health>("health").then(ready).catch(notice);
  }, []);
  useEffect(() => {
    if (!active.length && modal !== "jobs") return;
    const timer = setInterval(() => updateJobs().catch(notice), 1250);
    return () => clearInterval(timer);
  }, [active.length, modal]);
  const save = useCallback(async () => {
    const doc = current.current;
    if (last.current === doc) {
      saved("Saved");
      return;
    }
    const task = chain.current
      .catch(() => {})
      .then(async () => {
        if (last.current === doc) return;
        await api("projects/" + doc.id, doc, "PUT");
        last.current = doc;
        list((old) => [doc, ...old.filter((a) => a.id !== doc.id)]);
        if (current.current === doc) {
          saved("Saved");
          fail("");
        }
      });
    chain.current = task;
    try {
      await task;
    } catch (e) {
      saved("Unsaved");
      fail(String(e));
      throw e;
    }
  }, []);
  useEffect(() => {
    if (time > total) tick(total);
    const t = setTimeout(() => save().catch(() => {}), 430);
    const before = (e: BeforeUnloadEvent) => {
      if (current.current !== last.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeunload", before);
    };
  }, [p]);
  function switchTo(v: Project) {
    save()
      .then(() => {
        const doc = v.id === current.current.id ? current.current : v;
        setSolo("");
        last.current = current.current = doc;
        set(doc);
        undo.current = [];
        redo.current = [];
        localStorage.lastProject = doc.id;
        seek(0);
        pane("Library");
        drawer("");
        open("");
        saved("Saved");
        setFocus("");
        fail("");
      })
      .catch(notice);
  }
  async function create(v: Project) {
    await save();
    const doc = await api<Project>("projects", v);
    await refresh();
    switchTo(doc);
  }
  const upload: Studio["upload"] = (use) =>
    pick(
      ".png,.jpg,.jpeg,.webp,.mp4,.mov,.webm,.wav,.mp3,.ogg,.m4a",
      async (f) => {
        const a = await send<Asset>(f);
        await refresh();
        notice("Imported " + a.name);
        use?.(a);
      },
    );
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const begin = performance.now(),
      start = time;
    function advance(now: number) {
      const t = start + (now - begin) / 1000;
      if (t >= total && !loop) {
        tick(total);
        playback(false);
        return;
      }
      tick(t % total);
      id = requestAnimationFrame(advance);
    }
    id = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(id);
  }, [playing, total, loop]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (question || modal) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save()
          .then(() => notice("Project saved"))
          .catch(notice);
        return;
      }
      if (
        (e.target as Element).closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("commands");
      }
      if (mod && ["z", "y"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        history(!e.shiftKey && e.key.toLowerCase() !== "y");
      }
      if (e.key === "Escape") {
        drawer("");
        select("");
      }
      if (workspace !== "edit") return;
      if (
        e.code === "Space" &&
        (!(e.target as Element).closest("button") ||
          !!(e.target as Element).closest("button.sceneItem,button.clip"))
      ) {
        e.preventDefault();
        play(!playing);
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        seek(
          time +
            (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / p.fps),
        );
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  const value: Studio = {
    p,
    s,
    l,
    i,
    time,
    playing,
    solo: p.audio.some((a) => a.id === solo) ? solo : "",
    setSolo,
    play,
    seek,
    edit,
    scene,
    change,
    add,
    addScene,
    remove,
    select,
    panel,
    show,
    modal,
    open,
    assist,
    projects,
    switchTo,
    create,
    save,
    assets,
    refresh,
    upload,
    jobs,
    updateJobs,
    focus,
    setFocus,
    confirm,
    ...health,
  };
  const mode: "code" | "mixed" | "video" = (p as any).mode || "mixed";
  const setMode = (m: typeof mode) => {
    view("edit");
    drawer("");
    play(false);
    if (mode !== m) edit({ mode: m });
  };
  const goPlan = (to: "plan" | "skills") => {
    play(false);
    drawer("");
    endTour();
    view(to);
  };
  const endTour = () => {
    localStorage.welcomed = "1";
    step(-1);
  };
  return (
    <Store.Provider value={value}>
      <div
        className={
          "app drawer-" + tab + (workspace !== "edit" ? " planningApp" : "")
        }
      >
        <header className="topbar">
          <button
            className="brand"
            aria-label="Open project library"
            onClick={() => open("projects")}
          >
            <img src="/mark.svg" />
            <span>MotionStudio</span>
          </button>
          <span className="divider" />
          <B className="projectName" onClick={() => open("projects")}>
            <FolderClosed />
            <strong className="truncate">{p.name || "Untitled"}</strong>
            <ChevronDown />
          </B>
          <B className="saveState" onClick={() => save().catch(notice)}>
            {failure ? (
              <CloudOff />
            ) : status === "Saved" ? (
              <CloudCheck />
            ) : (
              <LoaderCircle />
            )}
            {status}
          </B>
          <span className="divider" />
          <div className="modeTabs" role="group" aria-label="Workspace mode">
            {(["mixed", "code", "video"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={workspace === "edit" && mode === m}
                className={
                  "modeTab" +
                  (workspace === "edit" && mode === m ? " current" : "")
                }
                onClick={() => setMode(m)}
              >
                {m === "code" ? "Code" : m === "mixed" ? "Studio" : "Video"}
              </button>
            ))}
            <button
              className={"modeTab" + (workspace === "plan" ? " current" : "")}
              aria-pressed={workspace === "plan"}
              onClick={() => goPlan("plan")}
            >
              <CalendarDays /> Plan
            </button>
            <button
              className={"modeTab" + (workspace === "skills" ? " current" : "")}
              aria-pressed={workspace === "skills"}
              onClick={() => goPlan("skills")}
            >
              <Blocks /> Skills
            </button>
          </div>
          <span className="divider undo" />
          <B
            className="undo"
            tip="Undo · Ctrl Z"
            disabled={!undo.current.length}
            onClick={() => history(true)}
          >
            <Undo2 />
          </B>
          <B
            className="undo"
            tip="Redo · Ctrl Shift Z"
            disabled={!redo.current.length}
            onClick={() => history(false)}
          >
            <Redo2 />
          </B>
          <span className="grow" />
          <B
            tip="Search commands · Ctrl K"
            className="search"
            onClick={() => open("commands")}
          >
            <Search />
          </B>
          <B
            tip="Version history"
            className="historyBtn"
            onClick={() => open("versions")}
          >
            <History />
          </B>
          <B
            aria-label="Renders"
            className="renders"
            onClick={() => open("jobs")}
          >
            <Video />
            <span>{active.length ? active[0].progress + "%" : "Renders"}</span>
          </B>
          <B
            aria-label="AI Assist"
            className="ai bordered"
            onClick={() => assist()}
          >
            <Sparkles />
            <span>AI Assist</span>
          </B>
          <B className="primary export" onClick={() => open("export")}>
            <ArrowUpFromLine /> Export
          </B>
        </header>
        {workspace !== "edit" ? (
          <Suspense fallback={<div className="toast">Opening planner…</div>}>
            <Planner
              key={p.id}
              skills={workspace === "skills"}
              goPlan={() => goPlan("plan")}
              studio={() => setMode("mixed")}
            />
          </Suspense>
        ) : (
          <>
            <nav>
              {nav.map(([title, Icon]) => (
                <B
                  key={title}
                  className={panel === title ? "active" : ""}
                  onClick={() => show(title)}
                >
                  <Icon />
                  <span>{title}</span>
                </B>
              ))}
              <B onClick={() => assist(undefined, true)}>
                <CodeXml />
                <span>Code</span>
              </B>
              <B onClick={() => open("voice")}>
                <Mic2 />
                <span>Voices</span>
              </B>
              <B onClick={() => open("transcribe")}>
                <Captions />
                <span>Transcribe</span>
              </B>
              <B onClick={() => open("rig")}>
                <Bone />
                <span>Rig</span>
              </B>
              <B onClick={() => open("model3d")}>
                <Box />
                <span>3D</span>
              </B>
              <B
                tip="Open HyperFrames Studio"
                onClick={() => open("hyperframes")}
              >
                <ExternalLink />
                <span>HyperFrames</span>
              </B>
              <span className="grow" />
              <B tip="Project settings" onClick={() => open("settings")}>
                <Settings2 />
              </B>
              <B tip="Take the tour" onClick={() => step(0)}>
                <CircleHelp />
              </B>
            </nav>
            {tab && (
              <button
                className="dismiss"
                aria-label="Close panel"
                onClick={() => drawer("")}
              />
            )}
            {mode === "video" ? (
              <Suspense
                fallback={<div className="toast">Opening video mode…</div>}
              >
                <VideoMode />
              </Suspense>
            ) : mode === "code" ? (
              <>
                <Panels />
                <Suspense
                  fallback={<div className="toast">Opening code mode…</div>}
                >
                  <CodeMode
                    loop={loop}
                    toggle={() => repeat(!loop)}
                    muted={muted}
                    mute={() => mute(!muted)}
                  />
                </Suspense>
                <Inspector />
                <Timeline />
              </>
            ) : (
              <>
                <Panels />
                <div className="middle">
                  <div className="mobilebar">
                    <B onClick={() => show(panel)}>
                      <PanelLeft />
                      {panel}
                    </B>
                    <span className="grow" />
                    <B onClick={() => drawer("inspector")}>
                      <SlidersHorizontal /> Inspector
                    </B>
                  </div>
                  <Stage
                    loop={loop}
                    toggle={() => repeat(!loop)}
                    muted={muted}
                    mute={() => mute(!muted)}
                  />
                </div>
                <Inspector />
                <Timeline />
              </>
            )}
          </>
        )}
        {failure && (
          <div className="saveError" role="alert">
            Save failed · {failure}
            <B onClick={() => save().catch(notice)}>Retry</B>
          </div>
        )}
        {tour >= 0 && !modal && (
          <div className={"tour step" + tour}>
            <div className="row">
              <strong>{tourSteps[tour][0]}</strong>
              <span className="grow" />
              <B tip="Skip tour" onClick={endTour}>
                <X />
              </B>
            </div>
            <p>{tourSteps[tour][1]}</p>
            <div className="row">
              <small>
                {tour + 1} / {tourSteps.length}
              </small>
              <span className="grow" />
              <B onClick={endTour}>Skip</B>
              <B
                className="primary"
                onClick={() =>
                  tour === tourSteps.length - 1 ? endTour() : step(tour + 1)
                }
              >
                {tour === tourSteps.length - 1 ? "Done" : "Next"}
                <ChevronRight />
              </B>
            </div>
          </div>
        )}
      </div>
      <Dialogs />
      {modal === "rig" && (
        <Suspense fallback={<div className="toast">Opening rig editor…</div>}>
          <RigLab />
        </Suspense>
      )}
      {modal === "transcribe" && (
        <Suspense
          fallback={<div className="toast">Opening transcription…</div>}
        >
          <Transcribe />
        </Suspense>
      )}
      {modal === "model3d" && (
        <Suspense fallback={<div className="toast">Opening 3D…</div>}>
          <ModelStage />
        </Suspense>
      )}
      {modal === "voice" && (
        <Suspense fallback={<div className="toast">Opening dialogue…</div>}>
          <VoicePanel />
        </Suspense>
      )}
      {modal === "hyperframes" && (
        <Suspense fallback={<div className="toast">Opening HyperFrames…</div>}>
          <HyperFrames />
        </Suspense>
      )}
      {modal === "library" && (
        <Modal wide title="Library" close={() => open("")}>
          <LibraryPanel variant="page" />
        </Modal>
      )}
      {modal === "python" && (
        <Suspense
          fallback={<div className="toast">Opening motion editor…</div>}
        >
          <MotionLab scope={scope} />
        </Suspense>
      )}
      {(modal === "assist" || modal === "code") && (
        <Suspense fallback={<div className="toast">Loading workspace…</div>}>
          <Workspace scope={scope} code={modal === "code"} />
        </Suspense>
      )}
      {question && (
        <Modal title="Confirm change" close={() => ask(undefined)}>
          <div className="stack">
            <p>{question.message}</p>
            <div className="row end">
              <B onClick={() => ask(undefined)}>Cancel</B>
              <B
                className="primary"
                onClick={() => {
                  ask(undefined);
                  Promise.resolve(question.action()).catch(notice);
                }}
              >
                Confirm
              </B>
            </div>
          </div>
        </Modal>
      )}
    </Store.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <Tooltip.Provider delayDuration={500}>
    <Loader />
    <Toast />
  </Tooltip.Provider>,
);
