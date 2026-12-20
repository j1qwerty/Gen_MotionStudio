import { useEffect, useState } from "react";
import {
  Archive,
  Check,
  Download,
  FileAudio2,
  FileImage,
  FileVideo2,
  FolderOpen,
  History,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Upload,
  X,
} from "lucide-react";
import { api } from "./ui";
import { blankProject, sample } from "./project";
import type { Asset, Job, Project, Revision, Scene } from "./model";
import "./dialogs.css";

type Props = {
  mode: string;
  close: () => void;
  p: Project;
  s: Scene;
  edit: (project: Project) => void;
  open: (project: Project, saved: boolean) => void;
  save: () => Promise<void>;
  notify: (text: string) => void;
  insertAsset: (a: Asset) => void;
};
const stamp = (v: string) => {
  try {
    return new Date(v).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return v;
  }
};
const download = (url: string, name: string) => {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};
const saveFile = async (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  download(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export function Dialogs({
  mode,
  close,
  p,
  s,
  edit,
  open,
  save,
  notify,
  insertAsset,
}: Props) {
  const [projects, setProjects] = useState<Project[]>([]),
    [assets, setAssets] = useState<Asset[]>([]),
    [jobs, setJobs] = useState<Job[]>([]),
    [versions, setVersions] = useState<Revision[]>([]),
    [voices, setVoices] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [name, setName] = useState(""),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Asset | null>(null),
    [draft, setDraft] = useState<Partial<Asset>>({}),
    [uploading, setUploading] = useState(false);
  const refresh = async () => {
    try {
      if (mode === "Projects") setProjects(await api<Project[]>("projects"));
      if (mode === "Media") setAssets(await api<Asset[]>("assets"));
      if (mode === "Export") setJobs(await api<Job[]>("jobs"));
      if (mode === "History")
        setVersions(await api<Revision[]>(`projects/${p.id}/versions`));
      setError("");
    } catch (e) {
      setError(String((e as Error).message || e));
    }
  };
  useEffect(() => {
    void refresh();
    if (mode === "Project settings")
      api<{ voices?: string[] }>("health")
        .then((h) => setVoices(h.voices || []))
        .catch(() => {});
    const id =
      mode === "Export" ? window.setInterval(() => void refresh(), 2500) : 0;
    return () => {
      if (id) clearInterval(id);
    };
  }, [mode, p.id]);
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
      notify(msg);
    } catch (e) {
      setError(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  };
  const field = (key: keyof Project, value: unknown) =>
    edit({ ...p, [key]: value });
  const upload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api<Asset>("assets", form);
      await refresh();
      setSelected(asset);
      setDraft(asset);
      notify("Media uploaded");
    } catch (e) {
      setError(String((e as Error).message || e));
    } finally {
      setUploading(false);
    }
  };
  const importBundle = async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    await act(async () => {
      const imported = await api<Project>("bundle", form);
      open(imported, true);
      close();
    }, "Project bundle imported");
  };
  return (
    <div className="ms-dialog-body">
      {mode === "Projects" && (
        <>
          <div className="ms-dialog-intro">
            <div className="ms-dialog-icon">
              <FolderOpen size={20} />
            </div>
            <div>
              <h2>Project library</h2>
              <p>Open, organize and move your motion studies.</p>
            </div>
          </div>
          <div className="ms-dialog-toolbar">
            <input
              placeholder="New project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              className="ms-d-primary"
              disabled={busy || !name.trim()}
              onClick={() => {
                const doc = blankProject(name.trim());
                void act(async () => {
                  await api("projects", doc);
                  open(doc, true);
                  close();
                }, "Project created");
              }}
            >
              <Plus size={15} /> New blank
            </button>
            <button
              disabled={busy || !name.trim()}
              onClick={() => {
                const doc = sample();
                doc.name = name.trim();
                void act(async () => {
                  await api("projects", doc);
                  open(doc, true);
                  close();
                }, "Sample project created");
              }}
            >
              <Plus size={15} /> Sample
            </button>
            <label className="ms-d-button">
              <Upload size={14} /> Import bundle
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(e) =>
                  e.target.files?.[0] && void importBundle(e.target.files[0])
                }
              />
            </label>
          </div>
          <div className="ms-projects">
            {projects.map((x) => (
              <article key={x.id}>
                <div className="ms-project-art">
                  <span>
                    {x.width} × {x.height}
                  </span>
                  <b>{x.scenes?.length || 0}</b>
                </div>
                <div className="ms-project-info">
                  <strong>{x.name}</strong>
                  <small>
                    {x.fps} fps · {x.mode} ·{" "}
                    {x.archived ? "Archived" : "Active"}
                  </small>
                </div>
                <button
                  title="Open project"
                  onClick={() => {
                    open(x, true);
                    close();
                  }}
                >
                  Open
                </button>
                <button
                  title="Duplicate"
                  onClick={() => {
                    const copy = structuredClone(x);
                    copy.id = crypto.randomUUID().slice(0, 12);
                    copy.name = x.name + " copy";
                    copy.archived = false;
                    void act(async () => {
                      await api("projects", copy);
                    }, "Project duplicated");
                  }}
                >
                  Duplicate
                </button>
                <button
                  title={
                    x.archived ? "Restore from archive" : "Archive project"
                  }
                  onClick={() =>
                    void act(
                      () =>
                        api(
                          `projects/${x.id}`,
                          { ...x, archived: !x.archived },
                          "PUT",
                        ),
                      x.archived ? "Project restored" : "Project archived",
                    )
                  }
                >
                  <Archive size={14} />
                </button>
                <button
                  title="Export bundle"
                  onClick={() =>
                    void act(async () => {
                      await save();
                      download(
                        `/api/projects/${x.id}/bundle`,
                        `${x.name.replace(/[^\w.-]+/g, "-")}.zip`,
                      );
                    }, "Project bundle ready")
                  }
                >
                  <Download size={14} />
                </button>
              </article>
            ))}
            {!projects.length && (
              <p className="ms-d-empty">
                No saved projects yet. Create one to start.
              </p>
            )}
          </div>
        </>
      )}
      {mode === "Project settings" && (
        <>
          <div className="ms-dialog-intro">
            <div className="ms-dialog-icon">
              <Save size={20} />
            </div>
            <div>
              <h2>Project settings</h2>
              <p>Set the delivery format and speech defaults.</p>
            </div>
          </div>
          <div className="ms-settings-grid">
            <label className="ms-d-wide">
              Project name
              <input
                value={p.name}
                onChange={(e) => field("name", e.target.value)}
              />
            </label>
            <label>
              Width
              <input
                type="number"
                min="2"
                step="2"
                defaultValue={p.width}
                onBlur={(e) => {
                  const n = Math.min(
                    7680,
                    Math.max(2, Math.round(+e.target.value / 2) * 2),
                  );
                  field("width", n);
                  e.target.value = String(n);
                }}
              />
            </label>
            <label>
              Height
              <input
                type="number"
                min="2"
                step="2"
                defaultValue={p.height}
                onBlur={(e) => {
                  const n = Math.min(
                    4320,
                    Math.max(2, Math.round(+e.target.value / 2) * 2),
                  );
                  field("height", n);
                  e.target.value = String(n);
                }}
              />
            </label>
            <label>
              Frame rate
              <select
                value={p.fps}
                onChange={(e) => field("fps", +e.target.value)}
              >
                {[12, 15, 24, 25, 30, 48, 50, 60].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Voice
              <select
                value={p.voice || ""}
                onChange={(e) => field("voice", e.target.value)}
              >
                <option value="">System default</option>
                {[...new Set([...voices, p.voice].filter(Boolean))].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label className="ms-d-toggle">
              <input
                type="checkbox"
                checked={p.captions}
                onChange={(e) => field("captions", e.target.checked)}
              />{" "}
              Captions enabled
            </label>
            <label className="ms-d-toggle">
              <input
                type="checkbox"
                checked={p.speech}
                onChange={(e) => field("speech", e.target.checked)}
              />{" "}
              Speech generation enabled
            </label>
          </div>
        </>
      )}
      {mode === "History" && (
        <>
          <div className="ms-dialog-intro">
            <div className="ms-dialog-icon">
              <History size={20} />
            </div>
            <div>
              <h2>Project history</h2>
              <p>Create named checkpoints and restore a prior state.</p>
            </div>
          </div>
          <div className="ms-dialog-toolbar">
            <input
              placeholder="Snapshot name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              className="ms-d-primary"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await save();
                  await api(`projects/${p.id}/versions`, {
                    name:
                      name.trim() ||
                      `Checkpoint · ${new Date().toLocaleString()}`,
                  });
                }, "Snapshot saved")
              }
            >
              <Plus size={15} /> Save snapshot
            </button>
          </div>
          <div className="ms-history-list">
            {versions.map((v) => (
              <article key={v.id}>
                <div>
                  <strong>{v.name}</strong>
                  <small>
                    {stamp(v.created)} · {v.project.scenes.length} scenes ·{" "}
                    {v.project.name}
                  </small>
                </div>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        `Restore “${v.name}”? Current unsaved edits will be replaced.`,
                      )
                    ) {
                      edit(structuredClone(v.project));
                      notify("Snapshot loaded; save project to keep it");
                    }
                  }}
                >
                  <RotateCcw size={14} /> Restore
                </button>
              </article>
            ))}
            {!versions.length && (
              <p className="ms-d-empty">No snapshots yet.</p>
            )}
          </div>
        </>
      )}
      {mode === "Export" && (
        <>
          <div className="ms-dialog-intro">
            <div className="ms-dialog-icon">
              <FileVideo2 size={20} />
            </div>
            <div>
              <h2>Render and export</h2>
              <p>
                Queue full video or current scene. Follow progress and download
                completed files.
              </p>
            </div>
          </div>
          <div className="ms-export-actions">
            <button
              className="ms-d-primary"
              disabled={busy}
              onClick={() =>
                void act(
                  () => api("jobs", { project: p, scene: "" }),
                  "Full project render queued",
                )
              }
            >
              <FileVideo2 size={15} /> Render full project
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void act(
                  () => api("jobs", { project: p, scene: s.id }),
                  `Render queued · ${s.name}`,
                )
              }
            >
              <FileImage size={15} /> Render current scene
            </button>
            <button
              onClick={() =>
                void act(async () => {
                  await save();
                  download(
                    `/api/projects/${p.id}/bundle`,
                    `${p.name.replace(/[^\w.-]+/g, "-")}.zip`,
                  );
                }, "Bundle downloaded")
              }
            >
              <Download size={14} /> Download project bundle
            </button>
          </div>
          <div className="ms-jobs">
            {jobs
              .filter((j) => j.project?.id === p.id)
              .map((j) => (
                <article key={j.id}>
                  <div className="ms-job-top">
                    <div>
                      <strong>
                        {j.scene
                          ? `Scene · ${p.scenes.find((x) => x.id === j.scene)?.name || j.scene}`
                          : "Full project"}
                      </strong>
                      <small>
                        {j.status} · {j.message || stamp(j.created)}
                      </small>
                    </div>
                    <b>
                      {j.status === "done"
                        ? "100%"
                        : `${Math.round(j.progress || 0)}%`}
                    </b>
                  </div>
                  <div className="ms-progress">
                    <i
                      style={{
                        width: `${j.status === "done" ? 100 : j.progress || 0}%`,
                      }}
                    />
                  </div>
                  <div className="ms-job-foot">
                    {j.files?.map((f) => (
                      <button
                        key={f}
                        onClick={() =>
                          download(
                            `/api/jobs/${j.id}/files/${encodeURIComponent(f)}`,
                            f,
                          )
                        }
                      >
                        <Download size={13} /> {f}
                      </button>
                    ))}
                    {j.status === "running" || j.status === "queued" ? (
                      <button
                        onClick={() =>
                          void act(
                            () => api(`jobs/${j.id}/cancel`, {}),
                            "Render cancelled",
                          )
                        }
                      >
                        <X size={13} /> Cancel
                      </button>
                    ) : j.status === "failed" || j.status === "cancelled" ? (
                      <button
                        onClick={() =>
                          void act(
                            () =>
                              api("jobs", {
                                project: j.project,
                                scene: j.scene,
                              }),
                            "Render retried",
                          )
                        }
                      >
                        <RotateCcw size={13} /> Retry
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            {!jobs.some((j) => j.project?.id === p.id) && (
              <p className="ms-d-empty">No render jobs for this project.</p>
            )}
          </div>
        </>
      )}
      {mode === "Media" && (
        <>
          <div className="ms-dialog-intro">
            <div className="ms-dialog-icon">
              <ImagePlus size={20} />
            </div>
            <div>
              <h2>Project media</h2>
              <p>
                Upload and organize images, video and audio used in your scenes.
              </p>
            </div>
          </div>
          <div className="ms-media-toolbar">
            <label className="ms-d-button">
              <Upload size={15} />
              {uploading ? "Uploading…" : "Upload media"}
              <input
                type="file"
                accept="image/*,video/*,audio/*"
                disabled={uploading}
                onChange={(e) =>
                  e.target.files?.[0] && void upload(e.target.files[0])
                }
              />
            </label>
            <input
              placeholder="Search media"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="ms-media-layout">
            <div className="ms-media-grid">
              {assets
                .filter((a) =>
                  `${a.name} ${a.source}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .map((a) => (
                  <button
                    key={a.src}
                    className={selected?.src === a.src ? "selected" : ""}
                    onClick={() => {
                      setSelected(a);
                      setDraft(a);
                    }}
                  >
                    <div className="ms-media-thumb">
                      {a.kind === "image" ? (
                        <img src={a.src} alt="" />
                      ) : a.kind === "video" ? (
                        <video src={a.src} />
                      ) : (
                        <FileAudio2 size={24} />
                      )}
                    </div>
                    <span>{a.name}</span>
                    <small>
                      {a.kind}
                      {a.missing ? " · missing" : ""}
                    </small>
                  </button>
                ))}
            </div>
            {selected && (
              <aside className="ms-media-detail">
                <div className="ms-media-preview">
                  {selected.kind === "image" ? (
                    <img src={selected.src} alt={selected.name} />
                  ) : selected.kind === "video" ? (
                    <video src={selected.src} controls />
                  ) : (
                    <audio src={selected.src} controls />
                  )}
                </div>
                <label>
                  Name
                  <input
                    value={draft.name || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Source
                  <input
                    value={draft.source || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, source: e.target.value })
                    }
                  />
                </label>
                <label>
                  License
                  <input
                    value={draft.license || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, license: e.target.value })
                    }
                  />
                </label>
                <label>
                  Prompt
                  <textarea
                    rows={3}
                    value={draft.prompt || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, prompt: e.target.value })
                    }
                  />
                </label>
                <div className="ms-media-buttons">
                  <button
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(selected.prompt || "")
                        .then(() => notify("Media prompt copied"))
                    }
                  >
                    Copy prompt
                  </button>
                  <button
                    onClick={() =>
                      void act(
                        () => api("assets", draft, "PUT"),
                        "Media metadata saved",
                      )
                    }
                  >
                    <Check size={14} /> Save metadata
                  </button>
                  <button
                    className="ms-d-primary"
                    onClick={() => {
                      insertAsset({ ...selected, ...draft });
                      notify("Media inserted");
                    }}
                  >
                    Insert into scene
                  </button>
                </div>
              </aside>
            )}
          </div>
        </>
      )}
      {error && <div className="ms-d-error">{error}</div>}
    </div>
  );
}
