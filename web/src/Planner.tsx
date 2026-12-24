import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Copy,
  FileText,
  History,
  LibraryBig,
  Mic2,
  Plus,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  MessagesSquare,
} from "lucide-react";
import {
  api,
  B,
  Check,
  Input,
  Area,
  Select,
  Num,
  notice,
  Modal,
  copy,
} from "./ui";
import { useStudio, stamp } from "./studio";
import {
  startOf,
  clock,
  lengthOf,
  uid,
  type Job,
  type Project,
  type StoryPlan,
} from "./model";
import { Comparison } from "./Diff";
import { ModelPicker, type BackendChoice } from "./ai/ModelPicker";
import { planFor, stories } from "./Formats";
import { ScenePlan, Monitor } from "./PlanScene";
import { References, Skills } from "./PlanLibrary";

type Action = "auto" | "script" | "storyboard" | "scene" | "render" | "narrate";
type Run = {
  id: string;
  created: string;
  action: Action;
  status: string;
  error: string;
  steps: {
    name: string;
    prompt: string;
    text: string;
    model?: string;
    error?: string;
  }[];
  candidate?: Project;
  at?: string;
  repeat?: string;
  jobId?: string;
  sceneId?: string;
  instructions?: string;
  parentId?: string;
};
const actions: [Action, string][] = [
  ["auto", "Complete video"],
  ["script", "Write script"],
  ["storyboard", "Build storyboard"],
  ["scene", "Revise current scene"],
  ["narrate", "Voice all dialogue"],
  ["render", "Export current story"],
];
const tabs = [
  ["Brief", FileText],
  ["Library", LibraryBig],
  ["Storyboard", Clapperboard],
  ["Runs", History],
  ["Chats", MessagesSquare],
] as const;
type Tab = (typeof tabs)[number][0];
const pending = (r: Run) =>
  ["queued", "scheduled", "running"].includes(r.status);
const label = (a: Action) => actions.find((x) => x[0] === a)?.[1];

export default function Planner({
  skills,
  goPlan,
  studio,
}: {
  skills: boolean;
  goPlan: () => void;
  studio: () => void;
}) {
  const {
    p,
    s,
    i,
    edit,
    seek,
    open,
    save,
    projects,
    switchTo,
    addScene,
    refresh,
    updateJobs,
    confirm,
    modal,
  } = useStudio();
  const plan = planFor(p);
  const change = (patch: Partial<StoryPlan>) =>
    edit({ plan: { ...plan, ...patch } }, "plan-" + Object.keys(patch)[0]);
  const [tab, setTab] = useState<Tab>("Brief"),
    [action, task] = useState<Action>("auto");
  const [instructions, write] = useState(""),
    [prompt, preview] = useState("");
  const [reply, paste] = useState("");
  const [choice, choose] = useState<BackendChoice>({
    providerId: "",
    toolId: "",
    model: "",
  });
  const [when, schedule] = useState(""),
    [repeat, recurs] = useState("once"),
    [render, exportVideo] = useState(true);
  const [runs, list] = useState<Run[]>([]),
    [focused, select] = useState(""),
    [parent, retry] = useState("");
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [historyError, problem] = useState("");
  const [voices, load] = useState<string[]>([]),
    [online, available] = useState(false);
  const url = "planning/" + p.id + "/";
  const version = useRef(0);
  async function fetchRuns() {
    const req = ++version.current;
    try {
      const rows = await api<Run[]>(url + "runs");
      if (version.current === req) {
        list(rows);
        problem("");
      }
    } catch (e) {
      if (req === version.current) problem(String(e));
    }
  }
  function getVoices() {
    api<{ available: boolean; voices_for_language?: Record<string, string[]> }>(
      "voice/health",
    )
      .then((r) => {
        available(r.available);
        load(Object.values(r.voices_for_language || {}).flat());
      })
      .catch(() => available(false));
  }
  useEffect(() => {
    if (!modal) getVoices();
  }, [modal]);
  useEffect(() => {
    void fetchRuns();
  }, []);
  const poll = runs.some(pending);
  useEffect(() => {
    if (!poll) return;
    const id = setInterval(
      fetchRuns,
      runs.some((r) => r.status === "running" || r.status === "queued")
        ? 2500
        : 15000,
    );
    return () => clearInterval(id);
  }, [poll, runs]);
  const localStep = action === "narrate" || action === "render";
  const baseline = runs.find((r) => r.id === parent)?.candidate;
  const run = runs.find((r) => r.id === focused) || runs[0];
  function pickAction(a: Action) {
    task(a);
    retry("");
    fail("");
    paste("");
    exportVideo(a === "auto");
  }
  async function submit(kind: "prompt" | "run" | "later" | "paste") {
    wait(true);
    fail("");
    try {
      if (kind === "later" && (!when || new Date(when).getTime() <= Date.now()))
        throw Error("Choose a future date and time.");
      const base = baseline || p;
      const draft = baseline
        ? { ...plan, script: planFor(baseline).script }
        : plan;
      const sceneId = parent
        ? runs.find((r) => r.id === parent)?.sceneId || s.id
        : s.id;
      const req = {
        project: { ...base, plan: draft },
        action,
        sceneId,
        instructions,
        ...choice,
        render: render && action !== "script",
        skill: plan.skill || "",
        parentId: parent,
        ...(kind === "later"
          ? { at: new Date(when).toISOString(), repeat }
          : {}),
      };
      if (kind === "prompt") {
        preview((await api<{ prompt: string }>(url + "prompt", req)).prompt);
        return;
      }
      await save();
      const { id } = await api<{ id: string }>(
        url + "run",
        kind === "paste" ? { ...req, render: false, pastedReply: reply } : req,
      );
      preview("");
      paste("");
      select(id);
      setTab("Runs");
      retry("");
      await fetchRuns();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function cancel(r: Run) {
    try {
      await api(url + "runs/" + r.id + "/cancel", {});
      await fetchRuns();
    } catch (e) {
      fail(String(e));
    }
  }
  function apply(r: Run, c: Project) {
    confirm(
      "Apply this result to “" +
        p.name +
        "”? A revision will preserve your current story.",
      async () => {
        await save();
        const patch =
          r.action === "script"
            ? { plan: { ...plan, script: planFor(c).script } }
            : r.action === "scene"
              ? {
                  scenes: p.scenes.map((a) =>
                    a.id === r.sceneId
                      ? c.scenes.find((x) => x.id === a.id) || a
                      : a,
                  ),
                  styles: [
                    ...p.styles,
                    ...c.styles.filter(
                      (t) => !p.styles.some((x) => x.id === t.id),
                    ),
                  ],
                  presets: [
                    ...p.presets,
                    ...c.presets.filter(
                      (t) => !p.presets.some((x) => x.id === t.id),
                    ),
                  ],
                  audio: [
                    ...p.audio,
                    ...c.audio.filter(
                      (t) =>
                        t.scene === r.sceneId &&
                        !p.audio.some((x) => x.id === t.id),
                    ),
                  ],
                }
              : {
                  scenes: c.scenes,
                  styles: c.styles,
                  presets: c.presets,
                  audio: c.audio,
                  captionCues: c.captionCues,
                  speech: c.speech,
                  captions: c.captions,
                  plan: { ...plan, script: planFor(c).script },
                };
        await api("validate", { ...p, ...patch });
        await api("projects/" + p.id + "/versions", {
          name: "Before " + label(r.action),
        });
        edit(patch);
        seek(r.action === "scene" ? startOf(p, i) : 0);
        await save();
        await refresh();
        setTab(r.action === "script" ? "Brief" : "Storyboard");
        pickAction(r.action === "script" ? "storyboard" : "scene");
        notice("Story updated");
      },
    );
  }
  if (skills)
    return (
      <Skills
        apply={(skill) => {
          change({ skill });
          goPlan();
          notice("Skill added to the agent prompt");
        }}
      />
    );
  return (
    <main className="planPage">
      <aside className="planOutline stack">
        <div className="row">
          <span className="planKicker grow">Project</span>
          <B tip="Create project" onClick={() => open("new-project")}>
            <Plus />
          </B>
        </div>
        <button className="row planProject" onClick={() => open("projects")}>
          <strong className="grow truncate">{p.seriesName || p.name}</strong>
          <ChevronRight />
        </button>
        <div className="row">
          <h2 className="grow">Stories</h2>
          <B tip="Create story" onClick={() => open("new-story")}>
            <Plus />
          </B>
        </div>
        <div className="pickList">
          {stories(p, projects).map((a) => (
            <button
              key={a.id}
              className={a.id === p.id ? "active" : ""}
              onClick={() => {
                if (a.id !== p.id) switchTo(a);
              }}
            >
              <span className="truncate">{a.name}</span>
              <small>{clock(lengthOf(a))}</small>
            </button>
          ))}
        </div>
        <B className="bordered" onClick={() => open("new-story")}>
          <Plus />
          New story
        </B>
        <hr />
        <div className="row">
          <h2 className="grow">Timeline</h2>
          <B
            tip="Add scene"
            onClick={() => {
              addScene();
              setTab("Storyboard");
            }}
          >
            <Plus />
          </B>
        </div>
        <div className="pickList">
          {p.scenes.map((a, n) => (
            <div key={a.id}>
              {(n === 0 || a.part) && (
                <div className="planKicker">{a.part || "Part 1"}</div>
              )}
              <button
                className={i === n && tab === "Storyboard" ? "active" : ""}
                onClick={() => {
                  seek(startOf(p, n));
                  setTab("Storyboard");
                  pickAction("scene");
                }}
              >
                <small>{clock(startOf(p, n))}</small>
                <span className="truncate">{a.name}</span>
              </button>
            </div>
          ))}
        </div>
        <B className="bordered" onClick={studio}>
          Open in Studio <ArrowRight />
        </B>
      </aside>
      <section className="planContent">
        <div className="planHeading">
          <div className="row">
            <div className="grow">
              <div className="planKicker">Planning & scheduling</div>
              <h1 className="truncate">{p.name}</h1>
            </div>
            <B tip="Story and export settings" onClick={() => open("settings")}>
              <Settings2 />
              {p.width} × {p.height}
            </B>
          </div>
          <div className="planTabs">
            {tabs.map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  setTab(name);
                  if (name === "Runs") void fetchRuns();
                }}
              >
                <Icon />
                {name}
                {name === "Library" && plan.refs.length > 0
                  ? " · " + plan.refs.length
                  : ""}
                {name === "Runs" && runs.length > 0 ? " · " + runs.length : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="planBody" key={tab}>
          {tab === "Brief" && (
            <div className="stack">
              <Input
                label="Story title"
                value={p.name}
                set={(name) => edit({ name }, "title")}
              />
              <Area
                label="Creative brief"
                rows={4}
                value={plan.brief}
                set={(brief) => change({ brief })}
                placeholder="Who is watching? Describe the idea, style and what the viewer should take away."
              />
              <div className="pair">
                <Input
                  label="Language"
                  value={plan.language}
                  set={(language) => change({ language })}
                />
                <Num
                  label="Target length · seconds"
                  value={plan.targetSeconds}
                  set={(n) => change({ targetSeconds: Math.round(n) })}
                  min={1}
                  step={1}
                />
              </div>
              <div className="row wrap">
                <h2 className="grow">Script</h2>
                <B
                  className={action === "script" ? "active" : "bordered"}
                  onClick={() => pickAction("script")}
                >
                  <Sparkles />
                  Write with AI
                </B>
              </div>
              <textarea
                aria-label="Script"
                rows={10}
                value={plan.script}
                onChange={(e) => change({ script: e.target.value })}
                placeholder="Write the script here or choose Write with AI, then Generate. Complete video drafts a script automatically when this is blank."
              />
              <div className="row wrap">
                <B className="bordered" onClick={() => setTab("Library")}>
                  <LibraryBig />
                  Choose references
                </B>
                <B
                  onClick={() => {
                    setTab("Storyboard");
                    pickAction("storyboard");
                  }}
                >
                  Storyboard <ArrowRight />
                </B>
              </div>
            </div>
          )}
          {tab === "Library" && <References plan={plan} change={change} />}
          {tab === "Storyboard" && (
            <ScenePlan plan={plan} change={change} studio={studio} />
          )}
          {tab === "Chats" && (
            <ChatLog
              url={url}
              reuse={(text) => {
                write(text);
                notice("Added to instructions");
              }}
            />
          )}
          {tab === "Runs" && (
            <div className="stack">
              <div className="row">
                <h2 className="grow">Runs & schedules</h2>
                <B tip="Refresh" onClick={fetchRuns}>
                  <RefreshCw />
                </B>
              </div>
              {historyError && (
                <p role="alert" className="error">
                  {historyError}
                </p>
              )}
              {!runs.length && !historyError && (
                <p>
                  Generate or schedule your first draft. Each step keeps the
                  prompt, response and result here.
                </p>
              )}
              <div className="pickList runList">
                {runs.map((r) => (
                  <button
                    className={r.id === run?.id ? "active" : ""}
                    key={r.id}
                    onClick={() => select(r.id)}
                  >
                    <span>{label(r.action)}</span>
                    <small>
                      {stamp(r.at || r.created)} ·{" "}
                      {r.repeat === "once" ? "" : r.repeat}
                    </small>
                    <strong>{r.status}</strong>
                  </button>
                ))}
              </div>
              {run && (
                <div className="stack" key={run.id}>
                  <div className="row wrap">
                    <h2 className="grow">{label(run.action)}</h2>
                    {pending(run) ? (
                      <B className="bordered" onClick={() => cancel(run)}>
                        <Square />
                        Cancel
                      </B>
                    ) : (
                      <B
                        className="bordered"
                        onClick={() => {
                          const idx = p.scenes.findIndex(
                            (x) => x.id === run.sceneId,
                          );
                          if (idx >= 0) seek(startOf(p, idx));
                          pickAction(run.action);
                          if (
                            run.action !== "render" &&
                            run.action !== "narrate"
                          )
                            retry(run.id);
                          write(run.instructions || "");
                          notice("Review the settings before running again");
                        }}
                      >
                        <RefreshCw />
                        {run.action === "render" || run.action === "narrate"
                          ? "Reuse action"
                          : "Revise instructions"}
                      </B>
                    )}
                  </div>
                  {run.instructions && <p>{run.instructions}</p>}
                  {run.error && (
                    <p role="alert" className="error">
                      {run.error}
                    </p>
                  )}
                  {run.steps.map((step, n) => (
                    <details
                      key={n}
                      className="planDetails"
                      open={step.name === "script"}
                    >
                      <summary>
                        {n + 1}. {step.name} · {step.model || run.status}
                      </summary>
                      <details>
                        <summary>Prompt</summary>
                        <pre>{step.prompt}</pre>
                        <B onClick={() => copy(step.prompt)}>Copy prompt</B>
                      </details>
                      <pre>
                        {step.text || step.error || "Waiting for response…"}
                      </pre>
                      {step.text && (
                        <B onClick={() => copy(step.text)}>
                          <Copy />
                          Copy result
                        </B>
                      )}
                      {step.name === "script" &&
                        step.text &&
                        run.action !== "script" && (
                          <B
                            className="bordered"
                            onClick={() => {
                              change({ script: step.text });
                              setTab("Brief");
                              pickAction("storyboard");
                            }}
                          >
                            Use this script
                          </B>
                        )}
                    </details>
                  ))}
                  {run.action !== "render" && run.candidate && (
                    <Candidate
                      run={run}
                      video={run.candidate}
                      apply={apply}
                      pin={(id, x, y, time, text) => {
                        change({
                          notes: [
                            ...plan.notes,
                            {
                              id: uid(),
                              sceneId: id,
                              time,
                              text,
                              x,
                              y,
                              include: true,
                            },
                          ],
                        });
                        task(run.action);
                        retry(run.id);
                        notice(
                          "Feedback pinned. Regenerate to revise this version.",
                        );
                      }}
                    />
                  )}
                  {run.jobId && <RenderStatus id={run.jobId} />}
                  {run.jobId && (
                    <B
                      className="bordered"
                      onClick={() => {
                        updateJobs().catch(notice);
                        open("jobs");
                      }}
                    >
                      View renders · {run.jobId}
                    </B>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      <aside className="planAgent stack">
        <div className="row">
          <Sparkles />
          <h2 className="grow">AI production</h2>
          <B tip="API providers" onClick={() => open("ai")}>
            <Settings2 />
          </B>
          <B tip="Coding tools" onClick={() => open("tools")}>
            <Terminal />
          </B>
        </div>
        <Select
          label="Generate"
          options={actions}
          value={action}
          set={pickAction}
        />
        <small>
          {action === "render"
            ? "Export a snapshot of this story with its saved quality settings."
            : action === "narrate"
              ? "Use the dialogue, narration or captions already in each scene."
              : action === "auto"
                ? "Use the script or write one, build scenes and prepare an editable video."
                : action === "scene"
                  ? "Only “" + s.name + "” will be revised."
                  : "Review and edit this step before continuing."}
        </small>
        {!localStep && (
          <>
            <ModelPicker
              key={action + modal}
              stage={action === "scene" ? "scene" : "video"}
              value={choice}
              onChange={choose}
              onManage={() => open("ai")}
            />
            <Area
              label={
                parent ? "Regeneration instructions" : "Additional instructions"
              }
              value={instructions}
              set={write}
              placeholder="Keep the characters. Make the opening faster."
            />
            {parent && (
              <div className="row">
                <small className="grow">
                  {baseline
                    ? "Revising the selected result"
                    : "Retrying from this story"}
                </small>
                <B onClick={() => retry("")}>Reset</B>
              </div>
            )}
            {plan.notes.length > 0 && (
              <details className="planDetails">
                <summary>
                  Feedback · {plan.notes.filter((n) => n.include).length}{" "}
                  selected
                </summary>
                {plan.notes.map((n) => (
                  <Check
                    key={n.id}
                    label={n.text}
                    value={n.include}
                    set={(include) =>
                      change({
                        notes: plan.notes.map((a) =>
                          a === n ? { ...a, include } : a,
                        ),
                      })
                    }
                  />
                ))}
              </details>
            )}
            {plan.skill && (
              <details className="planDetails">
                <summary>Attached skill</summary>
                <Area
                  rows={6}
                  label="Skill instructions"
                  value={plan.skill}
                  set={(skill) => change({ skill })}
                />
                <B onClick={() => change({ skill: "" })}>Detach skill</B>
              </details>
            )}
          </>
        )}
        {(action === "auto" || action === "narrate") && (
          <details className="planDetails" open={action === "narrate"}>
            <summary>Kokoro · {plan.kokoroVoice || "No narration"}</summary>
            <div className="stack">
              <Select
                label="Narrator"
                value={plan.kokoroVoice || ""}
                options={[
                  ["", "No narration"],
                  ...Array.from(
                    new Set([
                      ...voices,
                      ...(plan.kokoroVoice ? [plan.kokoroVoice] : []),
                    ]),
                  ),
                ]}
                set={(kokoroVoice) => change({ kokoroVoice })}
              />
              {!online && (
                <>
                  <small>
                    Start the local Kokoro API on port 8000 to load voices.
                  </small>
                  <B className="bordered" onClick={getVoices}>
                    Reconnect
                  </B>
                </>
              )}
              <Num
                label="Voice speed"
                min={0.5}
                max={2}
                step={0.05}
                value={plan.kokoroSpeed || 1}
                set={(kokoroSpeed) => change({ kokoroSpeed })}
              />
            </div>
          </details>
        )}
        <B className="bordered" onClick={() => open("voice")}>
          <Mic2 />
          Dialogue & captions
        </B>
        {action !== "script" && action !== "render" && (
          <Check
            label="Render MP4 after generation"
            value={render}
            set={exportVideo}
          />
        )}
        {!localStep && (
          <B
            className="bordered"
            disabled={busy}
            onClick={() => submit("prompt")}
          >
            <FileText />
            Preview prompt
          </B>
        )}
        <B className="primary" disabled={busy} onClick={() => submit("run")}>
          <Sparkles />
          {busy
            ? "Preparing…"
            : action === "render"
              ? "Start export"
              : action === "narrate"
                ? "Generate narration"
                : parent
                  ? "Regenerate"
                  : action === "auto"
                    ? "Generate video"
                    : "Generate step"}
        </B>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <hr />
        <div className="row">
          <CalendarDays />
          <h2>Schedule</h2>
        </div>
        <Input
          label={"Start · " + Intl.DateTimeFormat().resolvedOptions().timeZone}
          type="datetime-local"
          value={when}
          set={schedule}
        />
        <Select
          label="Repeat"
          value={repeat}
          options={[
            ["once", "Once"],
            ["daily", "Every 24 hours"],
            ["weekly", "Every 7 days"],
          ]}
          set={recurs}
        />
        <small>
          {when ? "Next run " + new Date(when).toLocaleString() + ". " : ""}Uses
          this snapshot. Keep the local API running. Missed runs resume once
          when it restarts.
        </small>
        <B
          className="bordered"
          disabled={busy || !when}
          onClick={() => submit("later")}
        >
          Schedule generation
        </B>
      </aside>
      {prompt && (
        <Modal title="First prompt for this run" wide close={() => preview("")}>
          <div className="stack">
            <textarea aria-label="Prompt" readOnly rows={13} value={prompt} />
            <B className="bordered" onClick={() => copy(prompt)}>
              <Copy />
              Copy prompt
            </B>
            {action !== "auto" ? (
              <>
                <Area
                  label="Reply from another tool"
                  value={reply}
                  set={paste}
                  rows={5}
                  placeholder={
                    action === "script"
                      ? "Paste the script here"
                      : "Paste the generated JSON here"
                  }
                />
                <B
                  className="primary"
                  disabled={busy || !reply.trim()}
                  onClick={() => submit("paste")}
                >
                  Validate & review reply
                </B>
              </>
            ) : (
              <p>
                Use Write script, Build storyboard or Revise current scene to
                paste a response from another tool.
              </p>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </main>
  );
}

function Candidate({
  run,
  video,
  apply,
  pin,
}: {
  pin: (id: string, x: number, y: number, t: number, text: string) => void;
  run: Run;
  video: Project;
  apply: (r: Run, c: Project) => void;
}) {
  const { p, create } = useStudio();
  const [idx, select] = useState(
    Math.max(
      0,
      video.scenes.findIndex(
        (s) => run.action === "scene" && s.id === run.sceneId,
      ),
    ),
  );
  return (
    <div className="stack">
      <h2>Review result</h2>
      {run.action !== "script" && (
        <>
          <Select
            label="Preview scene"
            value={String(idx)}
            options={video.scenes.map(
              (s, n) => [String(n), s.name] as [string, string],
            )}
            set={(n) => select(+n)}
          />
          <Monitor
            key={idx}
            video={video}
            index={idx}
            annotate={(x, y, t, text) =>
              pin(video.scenes[idx].id, x, y, t, text)
            }
          />
          <small>
            Click the preview to annotate this version and regenerate it.
          </small>
        </>
      )}
      <details className="planDetails">
        <summary>Compare with current story</summary>
        <Comparison a={p} b={video} />
      </details>
      <div className="row wrap">
        <B className="primary" onClick={() => apply(run, video)}>
          <CheckCircle2 />
          Apply result
        </B>
        <B
          className="bordered"
          onClick={() =>
            create({
              ...video,
              id: uid(),
              seriesId: p.seriesId || p.id,
              seriesName: p.seriesName || p.name,
              name: p.name + " · alternate",
            }).catch(notice)
          }
        >
          Save as new story
        </B>
      </div>
    </div>
  );
}

function ChatLog({
  url,
  reuse,
}: {
  url: string;
  reuse: (text: string) => void;
}) {
  const [messages, set] =
    useState<
      {
        role: string;
        stage: string;
        text: string;
        at: string;
        model?: string;
      }[]
    >();
  const [error, fail] = useState("");
  useEffect(() => {
    api<NonNullable<typeof messages>>(url + "chats")
      .then(set)
      .catch((e) => fail(e.message));
  }, [url]);
  return (
    <div className="stack">
      <h2>Story conversations</h2>
      <p>
        Recent prompts and responses from providers and local coding tools.
        Saved in the MotionStudio data folder.
      </p>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : !messages ? (
        <p>Loading…</p>
      ) : !messages.length ? (
        <p>Generate a script or use AI Assist to start a conversation.</p>
      ) : null}
      {messages
        ?.slice()
        .reverse()
        .map((m, n) => (
          <details className="planDetails" key={n} open={n === 0}>
            <summary>
              {m.role === "user" ? "You" : m.model || "Agent"} · {m.stage} ·{" "}
              {stamp(m.at)}
            </summary>
            <pre>{m.text}</pre>
            <div className="row">
              <B onClick={() => copy(m.text)}>Copy</B>
              <B onClick={() => reuse(m.text)}>Use as instructions</B>
            </div>
          </details>
        ))}
    </div>
  );
}

function RenderStatus({ id }: { id: string }) {
  const [job, set] = useState<Job>(),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true,
      timer = 0;
    const poll = async () => {
      try {
        const result = await api<Job>("jobs/" + id);
        if (!active) return;
        set(result);
        if (result.status === "running" || result.status === "queued")
          timer = window.setTimeout(poll, 1800);
      } catch (e) {
        if (active) fail(String(e));
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id]);
  if (error) return <p className="error">{error}</p>;
  if (!job) return <p>Loading render…</p>;
  const url = "/api/jobs/" + id + "/files/final.mp4";
  return (
    <div className="stack">
      <div className="row">
        <strong>Export · {job.status}</strong>
        <small>{job.progress}%</small>
      </div>
      {job.status === "done" ? (
        <>
          <video
            controls
            preload="metadata"
            style={{ width: "100%", maxHeight: "45vh" }}
            src={url}
          />
          <a href={url} download>
            Download MP4
          </a>
        </>
      ) : (
        <p>{job.message}</p>
      )}
    </div>
  );
}
