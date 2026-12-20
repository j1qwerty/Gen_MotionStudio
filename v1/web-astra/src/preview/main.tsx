/** Standalone preview page (Phase 4, REQ CLI-3) — no editor chrome.

Routes handled: /preview/element/{id} · /preview/scene/{pid}/{sid} ·
/preview/project/{pid}. Everything is read-only; rendering reuses the shared
canvas painter from the editor (web/src/Draw.tsx) so previews match the app.
*/
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Drawing, type Ops } from "../Draw";
import { Preview, Sound } from "../Preview";
import { type Project, startOf } from "../model";
import "../frame.css";
import "./preview.css";

type El = {
  id: string;
  kind: string;
  name: string;
  tags: string[];
  description: string;
  prompt: string;
  code: string;
  data: Record<string, unknown>;
  origin?: string;
  source?: string;
  updated?: string;
};
type Row = Record<string, any>;
type Payload = {
  element?: El;
  times?: number[];
  rows?: Record<string, Row>[];
  palette?: string[];
  dialogue?: Row[];
  sound?: { code: string; duration: number };
  error?: string;
};
type ScenePayload = {
  project: Record<string, any>;
  scene: Record<string, any>;
  times: number[];
  rows?: Record<string, Row>[];
  scripted?: boolean;
  note?: string;
  error?: string;
};
type ProjectPayload = {
  project: Record<string, any>;
  scenes: { id: string; name: string; duration: number }[];
  latestRender: { id: string; files: string[] } | null;
};

async function jget<T>(path: string): Promise<T> {
  const r = await fetch(path, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) {
    const d = await r.json().catch(() => null);
    throw Error(d?.detail || `Request failed (${r.status})`);
  }
  return r.json();
}

const KIND_LABEL: Record<string, string> = {
  style: "Art style",
  palette: "Color palette",
  character: "Character",
  scene: "Scene template",
  animation: "Animation",
  effect: "Effect",
  sound: "Sound",
  dialogue: "Dialogue script",
  snippet: "Code snippet",
};

function App() {
  const parts = location.pathname.replace(/^\/+|\/+$/g, "").split("/");
  // ["preview", kind, ...ids]
  if (parts[0] !== "preview") return <Error note="Unknown preview URL" />;
  const [, what, a, b] = parts;
  if (what === "element" && a) return <ElementView id={a} />;
  if (what === "sound" && a) return <ElementView id={a} />;
  if (what === "scene" && a && b) return <SceneView pid={a} sid={b} />;
  if (what === "project" && a) return <ProjectView pid={a} />;
  return (
    <Error note="Use /preview/element/{id}, /preview/scene/{projectId}/{sceneId}, or /preview/project/{id}" />
  );
}

function Error({ note }: { note: string }) {
  return (
    <main className="wrap">
      <p className="error">{note}</p>
    </main>
  );
}

/* --------------------------------- shared --------------------------------- */

function usePlayer(duration: number) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const anchor = useRef({ t: 0, now: 0 });
  useEffect(() => {
    if (!playing) return;
    anchor.current = { t, now: performance.now() };
    const tick = (now: number) => {
      const next =
        (anchor.current.t + (now - anchor.current.now) / 1000) %
        Math.max(duration, 0.001);
      setT(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, duration]);
  return { t, setT, playing, setPlaying };
}

function Scrub({
  t,
  set,
  max,
}: {
  t: number;
  set: (v: number) => void;
  max: number;
}) {
  return (
    <div className="row">
      <button onClick={() => set(0)} title="Restart">
        ⟲
      </button>
      <input
        type="range"
        min={0}
        max={Math.max(max, 0.001)}
        step={0.02}
        value={Math.min(t, max)}
        onChange={(e) => set(+e.target.value)}
        aria-label="Scrub time"
      />
      <code>
        {t.toFixed(2)}s / {max.toFixed(1)}s
      </code>
    </div>
  );
}

function Meta({
  title,
  chips,
  description,
  prompt,
  code,
}: {
  title: string;
  chips: string[];
  description: string;
  prompt: string;
  code: string;
}) {
  return (
    <section className="meta">
      <h1>{title}</h1>
      <div className="chips">
        {chips.filter(Boolean).map((c, i) => (
          <span className="chip" key={i}>
            {c}
          </span>
        ))}
      </div>
      {description && <p>{description}</p>}
      {prompt && (
        <details>
          <summary>Generation prompt</summary>
          <pre>{prompt}</pre>
        </details>
      )}
      {code && (
        <details>
          <summary>Code</summary>
          <pre>{code}</pre>
        </details>
      )}
      <p className="foot">
        <a href="/">Open MotionStudio</a> · preview-only page
      </p>
    </section>
  );
}

/* -------------------------------- element --------------------------------- */

function ElementView({ id }: { id: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const duration = Number(data?.element?.data?.duration) || 6;
  const { t, setT, playing, setPlaying } = usePlayer(duration);
  useEffect(() => {
    jget<Payload>(`/api/preview/element/${encodeURIComponent(id)}`)
      .then(setData)
      .catch((e) => setError(String(e?.message || e)));
  }, [id]);
  if (error) return <Error note={error} />;
  if (!data)
    return (
      <main className="wrap">
        <p className="muted">Loading…</p>
      </main>
    );
  const e = data.element!;
  const kind = e.kind;

  let stage: React.ReactNode = null;
  if (kind === "palette" || data.palette) {
    stage = (
      <div className="swatches">
        {(data.palette || []).map((c, i) => (
          <i key={i} style={{ background: String(c) }} title={String(c)} />
        ))}
      </div>
    );
  } else if (kind === "dialogue" && data.dialogue) {
    stage = (
      <table className="dlg">
        <tbody>
          {(data.dialogue as any[]).map((d, i) => (
            <tr key={i}>
              <th>{d.speaker || "—"}</th>
              <td>{String(d.text)}</td>
              <td className="muted">{d.direction}</td>
              <td className="muted">{Number(d.start).toFixed(1)}s</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (kind === "sound" && e.code) {
    stage = (
      <audio
        controls
        src={`/api/preview/sound/${encodeURIComponent(id)}`}
        style={{ width: "100%" }}
      />
    );
  } else if (kind === "animation" && data.rows) {
    const row = sampleRow(data.rows, data.times || [], t) || {};
    const b = row.base || {};
    stage = (
      <div className="anim">
        <div
          className="dot"
          style={{
            transform: `translate(${(b.x || 0) * 4}px, ${(b.y || 0) * 4}px) rotate(${b.rotation || 0}deg) scale(${b.scale || 1})`,
            opacity: b.opacity ?? 1,
          }}
        />
        <pre className="muted">
          {JSON.stringify(
            {
              x: b.x,
              y: b.y,
              rotation: b.rotation,
              scale: b.scale,
              opacity: b.opacity,
            },
            null,
            1,
          )}
        </pre>
      </div>
    );
  } else if (data.rows) {
    const row = sampleRow(data.rows, data.times || [], t) || {};
    const ops: Ops = (row.base || []) as Ops;
    stage = (
      <div className="stage">
        {ops.length ? (
          <Drawing commands={ops} />
        ) : (
          <p className="muted pad">No draw operations at this time.</p>
        )}
      </div>
    );
  } else {
    stage = (
      <p className="muted pad">
        {data.error || "Nothing previewable for this element."}
      </p>
    );
  }

  return (
    <main className="wrap">
      <div className="cols">
        <section className="player">
          {stage}
          <Scrub t={t} set={setT} max={duration} />
          <div className="row">
            <button onClick={() => setPlaying(!playing)}>
              {playing ? "Pause" : "Play"}
            </button>
          </div>
        </section>
        <Meta
          title={e.name}
          chips={[KIND_LABEL[kind] || kind, e.origin || "", ...(e.tags || [])]}
          description={e.description}
          prompt={e.prompt}
          code={e.code}
        />
      </div>
    </main>
  );
}

function sampleRow(
  rows: Record<string, Row>[],
  times: number[],
  t: number,
): Row | null {
  if (!rows.length) return null;
  let best = 0;
  for (let i = 0; i < times.length; i++) {
    if (times[i] <= t) best = i;
  }
  return rows[Math.min(best, rows.length - 1)] || null;
}

/* --------------------------------- scene ---------------------------------- */

function SceneView({ pid, sid }: { pid: string; sid: string }) {
  const [data, setData] = useState<ScenePayload | null>(null);
  const [project, loadProject] = useState<Project>();
  const [error, setError] = useState("");
  const duration = Number(data?.scene?.duration) || 5;
  const { t, setT, playing, setPlaying } = usePlayer(duration);
  const [job, setJob] = useState<Record<string, any> | null>(null);
  useEffect(() => {
    jget<Project>(`/api/projects/${pid}`)
      .then((p) => {
        const s = p.scenes.find((item) => item.id === sid);
        if (!s) throw new globalThis.Error("Scene not found");
        loadProject(p);
        setData({
          project: p,
          scene: s,
          times: [],
          scripted: !!(p.code || s.code || s.layers.some((l) => l.code)),
        });
      })
      .catch((e) => setError(String(e?.message || e)));
  }, [pid, sid]);
  if (error) return <Error note={error} />;
  if (!data)
    return (
      <main className="wrap">
        <p className="muted">Loading…</p>
      </main>
    );

  async function renderScene() {
    const full = await jget<Record<string, any>>(`/api/projects/${pid}`);
    const r = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: full, scene: sid }),
    }).then(async (x) => {
      if (!x.ok)
        throw Error(
          (await x.json().catch(() => null))?.detail ||
            `Render request failed (${x.status})`,
        );
      return x.json();
    });
    setJob(r);
    const timer = setInterval(async () => {
      const j = await jget<Record<string, any>>(`/api/jobs/${r.id}`);
      setJob(j);
      if (["done", "failed", "cancelled"].includes(j.status))
        clearInterval(timer);
    }, 2000);
  }

  if (!project) return null;
  const index = project.scenes.findIndex((s) => s.id === sid);
  return (
    <main className="wrap">
      <div className="cols">
        <section className="player">
          <div className="stage">
            <Preview
              p={project}
              s={project.scenes[index]}
              time={t}
              playing={playing}
            />
            {project.audio.map((c) => (
              <Sound
                key={c.id}
                p={project}
                c={c}
                playing={playing}
                time={startOf(project, index) + t}
              />
            ))}
          </div>
          <Scrub t={t} set={setT} max={duration} />
          <div className="row">
            <button onClick={() => setPlaying(!playing)}>
              {playing ? "Pause" : "Play"}
            </button>
            <button onClick={renderScene}>Render scene video</button>
            {job && (
              <span className="muted">
                {job.status} {job.progress ?? ""}%
              </span>
            )}
          </div>
          {job?.status === "done" && (
            <p>
              <a href={`/api/jobs/${job.id}/files/final.mp4`}>
                Download rendered scene
              </a>
            </p>
          )}
        </section>
        <Meta
          title={`${data.scene.name || "Scene"}`}
          chips={[
            `scene · ${duration.toFixed(1)}s`,
            `project · ${data.project.name}`,
            data.scripted ? "code-scripted" : "visual composition",
          ]}
          description={String(data.scene.caption || "")}
          prompt={String(data.scene.prompt || "")}
          code={String(data.scene.code || "")}
        />
      </div>
    </main>
  );
}

/* -------------------------------- project --------------------------------- */

function ProjectView({ pid }: { pid: string }) {
  const [data, setData] = useState<ProjectPayload | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    jget<ProjectPayload>(`/api/preview/project/${pid}`)
      .then(setData)
      .catch((e) => setError(String(e?.message || e)));
  }, [pid]);
  if (error) return <Error note={error} />;
  if (!data)
    return (
      <main className="wrap">
        <p className="muted">Loading…</p>
      </main>
    );
  const p = data.project;
  return (
    <main className="wrap">
      <div className="cols">
        <section className="player">
          <h1>{p.name}</h1>
          <p className="chips">
            <span className="chip">
              {p.width}×{p.height}
            </span>
            <span className="chip">{p.fps} fps</span>
            <span className="chip">{Number(p.duration).toFixed(1)}s</span>
          </p>
          <h2>Scenes</h2>
          <ul className="scenes">
            {data.scenes.map((s) => (
              <li key={s.id}>
                <a href={`/preview/scene/${pid}/${s.id}`}>{s.name}</a>
                <span className="muted">
                  {" "}
                  · {Number(s.duration).toFixed(1)}s
                </span>
              </li>
            ))}
          </ul>
          <h2>Latest render</h2>
          {data.latestRender ? (
            <p>
              {data.latestRender.files
                .filter((f) => /\.(mp4|png)$/.test(f))
                .map((f) => (
                  <a
                    key={f}
                    href={`/api/jobs/${data.latestRender!.id}/files/${f}`}
                  >
                    {f}
                  </a>
                ))}
            </p>
          ) : (
            <p className="muted">
              Not rendered yet. Render from the CLI or the editor.
            </p>
          )}
        </section>
        <Meta
          title={p.name}
          chips={[`project · ${p.id}`]}
          description=""
          prompt=""
          code=""
        />
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
