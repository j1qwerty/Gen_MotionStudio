import { useEffect, useState } from "react";
import { Command } from "cmdk";
import {
  Archive,
  ArchiveRestore,
  ArrowUpFromLine,
  Check,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  History,
  Import,
  MonitorPlay,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { useStudio, stamp } from "./studio";
import { lazy, Suspense } from "react";
const AiSettings = lazy(() => import("./ai/AiSettings").then((m) => ({ default: m.AiSettings })));
const ToolsSettings = lazy(() => import("./ai/ToolsSettings").then((m) => ({ default: m.ToolsSettings })));
import {
  B,
  Input,
  Area,
  Modal,
  Select,
  Check as Toggle,
  api,
  download,
  notice,
  pick,
  send,
  Tip,
} from "./ui";
import {
  uid,
  layer,
  lengthOf,
  startOf,
  clock,
  type Job,
  type Project,
  type Revision,
} from "./model";
import { Preview } from "./Preview";
import { Comparison } from "./Diff";
export function Dialogs() {
  const { modal, open } = useStudio();
  if (!modal) return null;
  return modal === "projects" ? (
    <Library />
  ) : modal === "ai" ? (
    <Suspense fallback={<div className="toast">Opening AI settings…</div>}>
      <AiSettings close={() => open("")} />
    </Suspense>
  ) : modal === "tools" ? (
    <Suspense fallback={<div className="toast">Opening tool settings…</div>}>
      <ToolsSettings close={() => open("")} />
    </Suspense>
  ) : modal === "versions" ? (
    <HistoryPanel />
  ) : modal === "settings" ? (
    <Settings />
  ) : modal === "export" ? (
    <Export />
  ) : modal === "jobs" ? (
    <Jobs />
  ) : modal === "commands" ? (
    <Commands />
  ) : null;
}
const formats = [
  "1920 × 1080",
  "1280 × 720",
  "854 × 480",
  "1080 × 1920",
  "720 × 1280",
  "1080 × 1080",
  "3840 × 2160",
];
function Format({ v, set }: { v: Project; set: (v: Project) => void }) {
  const value = v.width + " × " + v.height;
  return (
    <div className="pair">
      <Select
        label="Resolution"
        value={value}
        options={Array.from(new Set([...formats, value]))}
        set={(s) => {
          const [width, height] = s.split(" × ").map(Number);
          set({ ...v, width, height });
        }}
      />
      <Select
        label="Frames per second"
        value={String(v.fps)}
        options={Array.from(
          new Set(["24", "25", "30", "50", "60", String(v.fps)]),
        )}
        set={(s) => set({ ...v, fps: +s })}
      />
    </div>
  );
}
function Settings() {
  const { p, open, edit } = useStudio();
  const [theme, set] = useState(localStorage.theme || "Dark");
  return (
    <Modal title="Project settings" close={() => open("")}>
      <div className="stack">
        <Input
          label="Project name"
          value={p.name}
          set={(name) => edit({ name }, "name")}
        />
        <Input
          label="Tags, separated by commas"
          value={p.tags.join(",")}
          set={(tags) => edit({ tags: tags.split(",") }, "tags")}
        />
        <Format v={p} set={edit} />
        <hr />
        <Select
          label="Appearance"
          options={["Dark", "Light", "System"]}
          value={theme}
          set={(v) => {
            set(v);
            localStorage.theme = v;
            applyTheme();
          }}
        />
        <B className="bordered" onClick={() => open("versions")}>
          <History /> Version history
        </B>
        <B className="bordered" onClick={() => open("ai")}>
          <Sparkles /> AI providers &amp; models
        </B>
        <B className="bordered" onClick={() => open("tools")}>
          <Sparkles /> External AI tools
        </B>
        <B className="primary" onClick={() => open("")}>
          Done
        </B>
      </div>
    </Modal>
  );
}
export function applyTheme() {
  document.documentElement.dataset.theme =
    localStorage.theme === "Light" ||
    (localStorage.theme === "System" &&
      matchMedia("(prefers-color-scheme: light)").matches)
      ? "light"
      : "dark";
}
function Library() {
  const { p, open, projects, create, switchTo, edit, refresh, save, confirm } =
    useStudio();
  const [filter, set] = useState("Active"),
    [q, search] = useState(""),
    [legacy, load] = useState<Project[]>([]),
    [name, rename] = useState(""),
    [style, choose] = useState("All styles");
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (filter === "Legacy") api<Project[]>("legacy").then(load).catch(notice);
  }, [filter]);
  const items = (
    filter === "Legacy"
      ? legacy
      : projects
          .map((a) => (a.id === p.id ? p : a))
          .filter((a) => a.archived === (filter === "Archived"))
  ).filter(
    (a) =>
      [a.name, ...a.tags].join(" ").toLowerCase().includes(q.toLowerCase()) &&
      (style === "All styles" ||
        a.scenes.some(
          (s) => a.styles.find((t) => t.id === s.style)?.name === style,
        )),
  );
  function duplicate(a: Project, blank = false) {
    const v = {
      ...a,
      id: uid(),
      name: blank ? name.trim() : a.name + (filter === "Legacy" ? "" : " copy"),
      archived: false,
    };
    if (blank)
      Object.assign(v, {
        tags: [],
        audio: [],
        markers: [],
        speech: false,
        captions: false,
        scenes: [
          {
            id: uid(),
            name: "Opening",
            duration: 5,
            background: "#262433",
            camera: "Still",
            transition: "Cut",
            style: "",
            layers: [{ ...layer("text"), text: v.name }],
            voice: "",
            caption: "",
            prompt: "",
          },
        ],
      });
    wait(true);
    create(v)
      .catch(notice)
      .finally(() => wait(false));
  }
  return (
    <Modal title="Project library" wide close={() => open("")}>
      <div className="stack">
        <div className="row wrap">
          <input
            className="grow"
            aria-label="New project name"
            placeholder="New project name"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <B
            className="primary"
            disabled={!name.trim() || busy}
            onClick={() => duplicate(p, true)}
          >
            <Plus /> Create project
          </B>
          <B
            className="bordered"
            onClick={() =>
              pick(".zip,.json", async (file) => {
                if (file.name.toLowerCase().endsWith(".zip")) {
                  const v = await send<Project>(file, "bundle");
                  await refresh();
                  switchTo(v);
                } else {
                  const v = JSON.parse(await file.text());
                  await create({ ...v, id: uid(), archived: false });
                }
              })
            }
          >
            <Import /> Import
          </B>
          <B className="bordered" onClick={() => download(p, p.name)}>
            <FileJson /> JSON
          </B>
          <B
            className="bordered"
            onClick={() =>
              save()
                .then(() => {
                  location.href = "/api/projects/" + p.id + "/bundle";
                })
                .catch(notice)
            }
          >
            <Download /> Save bundle
          </B>
        </div>
        <div className="row wrap">
          <div className="tabs">
            {["Active", "Archived", "Legacy"].map((v) => (
              <B
                key={v}
                className={filter === v ? "current" : ""}
                onClick={() => set(v)}
              >
                {v}
              </B>
            ))}
          </div>
          <span className="grow" />
          <select
            aria-label="Filter by style"
            value={style}
            onChange={(e) => choose(e.target.value)}
          >
            {[
              "All styles",
              ...new Set(projects.flatMap((a) => a.styles.map((t) => t.name))),
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <input
            placeholder="Search names or tags"
            aria-label="Search projects"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {filter === "Legacy" && (
          <p>
            Open a converted copy from MotionVideoStudio. The original brief
            stays in place.
          </p>
        )}
        {!items.length && <p>No matching projects.</p>}
        <div className="gallery">
          {items.map((a) => (
            <div className="tile" key={a.id}>
              <button
                className="projectCard"
                onClick={() =>
                  filter === "Legacy" ? duplicate(a) : switchTo(a)
                }
              >
                {a.scenes[0] && <Preview p={a} s={a.scenes[0]} />}
                <strong>{a.name}</strong>
              </button>
              <div className="row">
                <span className="grow">
                  {a.scenes.length} scenes · {clock(lengthOf(a))}
                </span>
                {filter !== "Legacy" && (
                  <>
                    <B tip="Duplicate project" onClick={() => duplicate(a)}>
                      <Copy />
                    </B>
                    <B
                      tip={a.archived ? "Restore project" : "Archive project"}
                      onClick={() =>
                        confirm(
                          (a.archived ? "Restore " : "Archive ") + a.name + "?",
                          async () => {
                            const patch = { archived: !a.archived };
                            if (p.id === a.id) edit(patch);
                            else
                              await api(
                                "projects/" + a.id,
                                { ...a, ...patch },
                                "PUT",
                              );
                            await refresh();
                          },
                        )
                      }
                    >
                      {a.archived ? <ArchiveRestore /> : <Archive />}
                    </B>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
function HistoryPanel() {
  const { p, save, edit, open, confirm } = useStudio();
  const [versions, set] = useState<Revision[]>([]),
    [name, write] = useState(""),
    [focus, view] = useState<Revision>(),
    [busy, wait] = useState(false);
  const url = "projects/" + p.id + "/versions";
  useEffect(() => {
    api<Revision[]>(url).then(set).catch(notice);
  }, [url]);
  async function snapshot() {
    wait(true);
    try {
      await save();
      const r = await api<Revision>(url, {
        name: name.trim() || "Snapshot " + (versions.length + 1),
      });
      set([r, ...versions]);
      write("");
      notice("Snapshot saved");
    } catch (e) {
      notice(e);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Version history" close={() => open("")} wide>
      <div className="two">
        <div className="stack">
          <Input
            label="Snapshot name"
            value={name}
            set={write}
            placeholder="Before changing the intro"
          />
          <B className="primary" disabled={busy} onClick={snapshot}>
            <Plus /> Save snapshot
          </B>
          {!versions.length && (
            <p>Save a snapshot to compare or restore it later.</p>
          )}
          {versions.map((v) => (
            <B
              className={"bordered " + (v === focus ? "active" : "")}
              key={v.id}
              onClick={() => view(v)}
            >
              {v.name} · {stamp(v.created)}
            </B>
          ))}
        </div>
        {focus ? (
          <div className="stack">
            <Preview p={focus.project} s={focus.project.scenes[0]} />
            <Comparison a={p} b={focus.project} />
            <B
              className="primary"
              onClick={() =>
                confirm(
                  "Restore this version? You can undo this change.",
                  () => {
                    edit(focus.project);
                    open("");
                  },
                )
              }
            >
              <RotateCcw /> Restore snapshot
            </B>
          </div>
        ) : (
          <p>Select a version to compare with the current project.</p>
        )}
      </div>
    </Modal>
  );
}
function Export() {
  const { p, s, open, ffmpeg, updateJobs } = useStudio();
  const [v, set] = useState(p),
    [scope, select] = useState("Whole video"),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [warnings, warn] = useState<string[]>([]);
  const [presets, savePresets] = useState<
    { width: number; height: number; fps: number }[]
  >(() => JSON.parse(localStorage.exportFormats || "[]"));
  useEffect(() => {
    api<{ warnings: string[] }>("validate", v)
      .then((r) => warn(r.warnings))
      .catch((e) => fail(e.message));
  }, [v]);
  async function submit() {
    wait(true);
    try {
      await api("jobs", {
        project: v,
        scene: scope === "Whole video" ? "" : s.id,
      });
      await updateJobs();
      open("jobs");
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Export video" close={() => open("")}>
      <div className="stack">
        <div
          className="exportThumb"
          style={{
            width: "min(100%, " + (240 * v.width) / v.height + "px)",
            margin: "auto",
          }}
        >
          <Preview p={v} s={scope === "Whole video" ? v.scenes[0] : s} />
        </div>
        <Select
          label="Render range"
          value={scope}
          options={["Whole video", "Scene · " + s.name]}
          set={select}
        />
        <Format v={v} set={set} />
        <div className="row wrap">
          <B
            className="bordered"
            onClick={() => {
              const next = [
                { width: v.width, height: v.height, fps: v.fps },
                ...presets.filter(
                  (a) =>
                    a.width !== v.width ||
                    a.height !== v.height ||
                    a.fps !== v.fps,
                ),
              ].slice(0, 5);
              savePresets(next);
              localStorage.exportFormats = JSON.stringify(next);
            }}
          >
            Save format
          </B>
          {presets.map((a) => (
            <B
              key={a.width + "-" + a.height + "-" + a.fps}
              onClick={() => set({ ...v, ...a })}
            >
              {a.width}×{a.height} · {a.fps} fps
            </B>
          ))}
        </div>
        <Toggle
          label="Burn in captions and export SRT"
          value={v.captions}
          set={(captions) => set({ ...v, captions })}
        />
        <div className="row">
          <span className="grow">
            MP4 · H.264 ·{" "}
            {clock(scope === "Whole video" ? lengthOf(v) : s.duration)}
          </span>
          <span className="success">
            {ffmpeg ? "FFmpeg ready" : "Check FFmpeg"}
          </span>
        </div>
        {!!warnings.length && <p className="error">{warnings.join(" ")}</p>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <B className="primary" disabled={busy || !ffmpeg} onClick={submit}>
          <ArrowUpFromLine /> {busy ? "Queuing…" : "Start export"}
        </B>
      </div>
    </Modal>
  );
}
function Jobs() {
  const { p, jobs, open, updateJobs, create } = useStudio();
  const [q, set] = useState(""),
    [status, select] = useState("All statuses"),
    [focus, view] = useState(""),
    [other, compare] = useState(""),
    [legacy, load] = useState<any[]>([]);
  useEffect(() => {
    api<any[]>("legacy-jobs")
      .then(load)
      .catch(() => {});
  }, []);
  const list = jobs.filter((j) => {
    const a = j.project;
    return (
      (status === "All statuses" || j.status === status) &&
      [
        a.name,
        ...a.tags,
        ...a.styles
          .filter((b) => a.scenes.some((s) => s.style === b.id))
          .map((b) => b.name),
        j.created.slice(0, 10),
        a.voice,
        ...a.audio.map((t) => t.name),
        a.width + "x" + a.height,
        a.width === a.height ? "1:1" : a.width > a.height ? "16:9" : "9:16",
        lengthOf(a) + "s",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
    );
  });
  const details = jobs.find((j) => j.id === focus);
  const file = (j: Job, f: string) => "/api/jobs/" + j.id + "/files/" + f;
  return (
    <Modal title="Render library" wide close={() => open("")}>
      <div className="stack">
        <div className="row wrap">
          <input
            className="grow"
            placeholder="Search name, style, date, tags, audio, duration or resolution"
            aria-label="Search renders"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <select
            aria-label="Render status"
            value={status}
            onChange={(e) => select(e.target.value)}
          >
            {[
              "All statuses",
              "queued",
              "running",
              "done",
              "failed",
              "cancelled",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <B className="primary" onClick={() => open("export")}>
            New export
          </B>
        </div>
        {details && (
          <div className="stack">
            <div className="row">
              <h3>{details.project.name}</h3>
              <span className="grow" />
              <B tip="Close video" onClick={() => view("")}>
                <X />
              </B>
            </div>
            <video
              className="player"
              controls
              src={file(details, "final.mp4")}
            />
            <div className="row wrap">
              {details.files.map((f) => (
                <a key={f} href={file(details, f)} download>
                  {f}
                </a>
              ))}
              <B onClick={() => download(details.project, "render-input")}>
                Input JSON
              </B>
              <B
                onClick={() =>
                  create({
                    ...details.project,
                    id: uid(),
                    name: details.project.name + " · render copy",
                  }).catch(notice)
                }
              >
                Open as copy
              </B>
            </div>
            <Select
              label="Compare render inputs"
              value={other}
              set={compare}
              options={[
                ["", "Choose render"],
                ...jobs
                  .filter((j) => j !== details)
                  .map(
                    (j) =>
                      [j.id, j.project.name + " · " + stamp(j.created)] as [
                        string,
                        string,
                      ],
                  ),
              ]}
            />
            {other && (
              <Comparison
                a={details.project}
                b={jobs.find((j) => j.id === other)!.project}
              />
            )}
          </div>
        )}
        {!list.length && (
          <p>
            {jobs.length
              ? "No matching renders."
              : "Export a scene or a full video to see it here."}
          </p>
        )}
        {list
          .slice()
          .sort((a, b) => b.created.localeCompare(a.created))
          .map((j) => (
            <div className="job" key={j.id}>
              {j.status === "done" ? (
                <button
                  aria-label="Watch render"
                  onClick={() => {
                    view(j.id);
                    compare("");
                  }}
                >
                  <img src={file(j, "cover.png")} />
                </button>
              ) : (
                <MonitorPlay />
              )}
              <div className="grow">
                <strong>
                  {j.project.name} ·{" "}
                  {j.scene
                    ? j.project.scenes.find((t) => t.id === j.scene)?.name
                    : "Full video"}
                </strong>
                <p>
                  {stamp(j.created)} · {j.project.width} × {j.project.height} ·{" "}
                  {j.status}{" "}
                  {j.eta > 0 ? " · " + Math.ceil(j.eta) + "s left" : ""}
                </p>
                <p>{j.message}</p>
                {["running", "queued"].includes(j.status) && (
                  <progress max={100} value={j.progress} />
                )}
              </div>
              {j.status === "done" ? (
                <>
                  <B onClick={() => view(j.id)}>View</B>
                  <a
                    href={file(j, "final.mp4")}
                    download={j.project.name + ".mp4"}
                  >
                    <Download /> MP4
                  </a>
                </>
              ) : ["failed", "cancelled"].includes(j.status) ? (
                <B
                  onClick={() =>
                    api("jobs", { project: j.project, scene: j.scene })
                      .then(updateJobs)
                      .catch(notice)
                  }
                >
                  Retry
                </B>
              ) : (
                <B
                  onClick={() =>
                    api("jobs/" + j.id + "/cancel", {})
                      .then(updateJobs)
                      .catch(notice)
                  }
                >
                  Cancel
                </B>
              )}
            </div>
          ))}
        {!!legacy.length && (
          <details>
            <summary>MotionVideoStudio history ({legacy.length})</summary>
            {legacy.map((j) => (
              <div className="row" key={j.id}>
                <span className="grow">{j.title || j.name || j.id}</span>
                <a href={j.url || j.video} target="_blank">
                  Open video
                </a>
              </div>
            ))}
          </details>
        )}
      </div>
    </Modal>
  );
}
function Commands() {
  const { p, open, addScene, show, seek, assist } = useStudio();
  const actions: [string, () => void][] = [
    ["Add scene", () => addScene()],
    ["AI Assist", () => assist()],
    ...["Scenes", "Styles", "Media", "Characters", "Motion", "Audio"].map(
      (k) => [k, () => show(k)] as [string, () => void],
    ),
    ...["projects", "export", "jobs", "settings", "versions"].map(
      (k) => ["Open " + k, () => open(k)] as [string, () => void],
    ),
    ...p.scenes.map(
      (s, i) =>
        ["Go to " + s.name, () => seek(startOf(p, i))] as [string, () => void],
    ),
  ];
  return (
    <Modal title="Search commands" close={() => open("")}>
      <Command loop>
        <Command.Input autoFocus placeholder="Find a scene or action…" />
        <Command.List>
          <Command.Empty>No matching commands.</Command.Empty>
          {actions.map(([name, action], i) => (
            <Command.Item
              key={i}
              onSelect={() => {
                open("");
                action();
              }}
            >
              {name}
              <ChevronRight />
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </Modal>
  );
}
