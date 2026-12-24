import { useEffect, useState } from "react";
import {
  Code2,
  Pause,
  Play,
  MessageSquarePlus,
  Plus,
  Trash2,
  Mic2,
  ArrowRight,
} from "lucide-react";
import { B, Area, Input, Num, Check, notice, Select } from "./ui";
import { useStudio, cameras, transitions } from "./studio";
import { line, uid, startOf, type Project, type StoryPlan } from "./model";
import { Preview, Sound } from "./Preview";

export function Monitor({
  video,
  index,
  annotate,
}: {
  video: Project;
  index: number;
  annotate?: (x: number, y: number, time: number, text: string) => void;
}) {
  const s = video.scenes[index] || video.scenes[0];
  const [t, seek] = useState(0),
    [playing, play] = useState(false),
    [comment, write] = useState(""),
    [pin, mark] = useState<{ x: number; y: number }>();
  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    const start = performance.now() - t * 1000;
    function frame(now: number) {
      const sec = (now - start) / 1000;
      seek(Math.min(s.duration, sec));
      if (sec >= s.duration) play(false);
      else handle = requestAnimationFrame(frame);
    }
    handle = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(handle);
  }, [playing, s.duration]);
  return (
    <div className="stack">
      <div className="planMonitor">
        <div
          className="planImage"
          style={{
            width: "min(100%, " + (video.width / video.height) * 37 + "vh)",
          }}
        >
          <Preview
            p={video}
            s={s}
            time={Math.min(t, s.duration)}
            playing={playing}
          />
          {video.audio
            .filter((c) => !c.scene || c.scene === s.id)
            .map((c) => (
              <Sound
                key={c.id}
                p={video}
                c={c}
                time={startOf(video, index) + t}
                playing={playing}
              />
            ))}
          {annotate && (
            <button
              className="pinSurface"
              aria-label="Place a comment on preview"
              onClick={(e) => {
                play(false);
                const r = e.currentTarget.getBoundingClientRect();
                mark(
                  e.detail
                    ? {
                        x: (e.clientX - r.left) / r.width,
                        y: (e.clientY - r.top) / r.height,
                      }
                    : { x: 0.5, y: 0.5 },
                );
              }}
            >
              {pin && (
                <span
                  className="planPin"
                  style={{ left: pin.x * 100 + "%", top: pin.y * 100 + "%" }}
                />
              )}
            </button>
          )}
        </div>
      </div>
      <div className="row">
        <B
          tip={playing ? "Pause" : "Play scene"}
          onClick={() => {
            if (t >= s.duration) seek(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : <Play />}
        </B>
        <input
          type="range"
          aria-label="Scene preview time"
          min={0}
          max={s.duration}
          step={1 / video.fps}
          value={t}
          className="grow"
          onChange={(e) => {
            play(false);
            seek(+e.target.value);
          }}
        />
        <small>
          {t.toFixed(2)} / {s.duration}s
        </small>
        {annotate && (
          <B
            tip="Add a comment"
            onClick={() => {
              play(false);
              mark({ x: 0.5, y: 0.5 });
            }}
          >
            <MessageSquarePlus />
          </B>
        )}
      </div>
      {annotate && pin && (
        <div className="row wrap">
          <input
            className="grow"
            aria-label="Comment"
            value={comment}
            onChange={(e) => write(e.target.value)}
            placeholder="What should change here?"
          />
          <B
            className="primary"
            disabled={!comment.trim()}
            onClick={() => {
              annotate(pin.x, pin.y, t, comment.trim());
              mark(undefined);
              write("");
            }}
          >
            Pin comment
          </B>
          <B onClick={() => mark(undefined)}>Cancel</B>
        </div>
      )}
    </div>
  );
}

export function ScenePlan({
  plan,
  change,
  studio,
}: {
  plan: StoryPlan;
  change: (patch: Partial<StoryPlan>) => void;
  studio: () => void;
}) {
  const { p, s, i, scene, open, assist } = useStudio();
  return (
    <div className="stack">
      <div className="row wrap">
        <h2 className="grow">
          Scene {i + 1} · {s.name}
        </h2>
        <B
          className="bordered"
          onClick={() => assist({ group: "scenes", id: s.id, script: true })}
        >
          <Code2 />
          Edit code
        </B>
        <B className="bordered" onClick={studio}>
          Studio <ArrowRight />
        </B>
      </div>
      <Monitor
        video={p}
        index={i}
        key={s.id}
        annotate={(x, y, time, text) => {
          change({
            notes: [
              ...plan.notes,
              { id: uid(), sceneId: s.id, time, text, x, y, include: true },
            ],
          });
          notice("Comment added to your prompt");
        }}
      />
      <small>
        Click the preview to pin feedback at a frame. Checked comments go into
        your next prompt.
      </small>
      {plan.notes
        .filter((n) => n.sceneId === s.id)
        .map((n) => (
          <div className="row" key={n.id}>
            <Check
              label={n.time.toFixed(2) + "s"}
              value={n.include}
              set={(include) =>
                change({
                  notes: plan.notes.map((a) =>
                    a === n ? { ...n, include } : a,
                  ),
                })
              }
            />
            <input
              className="grow"
              aria-label="Feedback"
              value={n.text}
              onChange={(e) =>
                change({
                  notes: plan.notes.map((a) =>
                    a === n ? { ...n, text: e.target.value } : a,
                  ),
                })
              }
            />
            <B
              tip="Remove comment"
              onClick={() =>
                change({ notes: plan.notes.filter((a) => a !== n) })
              }
            >
              <Trash2 />
            </B>
          </div>
        ))}
      <div className="pair">
        <Input
          label="Scene name"
          value={s.name}
          set={(name) => scene({ name })}
        />
        <Num
          label="Duration · seconds"
          value={s.duration}
          min={0.1}
          set={(duration) => scene({ duration })}
        />
      </div>
      <Input
        label="Start a timeline part here"
        value={s.part || ""}
        placeholder="Leave blank to continue the previous part"
        maxLength={160}
        set={(part) => scene({ part })}
      />
      <div className="pair">
        <Select
          label="Camera"
          value={s.camera}
          options={cameras}
          set={(camera) => scene({ camera })}
        />
        <Select
          label="Transition"
          value={s.transition}
          options={transitions}
          set={(transition) => scene({ transition })}
        />
      </div>
      <Area
        label="Background and visual direction"
        value={s.prompt}
        set={(prompt) => scene({ prompt })}
      />
      <Input
        label="Caption"
        value={s.caption}
        set={(caption) => scene({ caption })}
      />
      <div className="row wrap">
        <h2 className="grow">Dialogue</h2>
        <B onClick={() => scene({ dialogue: [...s.dialogue, line()] })}>
          <Plus />
          Line
        </B>
        <B className="bordered" onClick={() => open("voice")}>
          <Mic2 />
          Voices & captions
        </B>
      </div>
      {s.dialogue.map((d) => (
        <div key={d.id} className="row">
          <input
            style={{ width: "24%" }}
            placeholder="Speaker"
            aria-label="Speaker"
            value={d.speaker}
            onChange={(e) =>
              scene({
                dialogue: s.dialogue.map((a) =>
                  a === d ? { ...a, speaker: e.target.value } : a,
                ),
              })
            }
          />
          <input
            className="grow"
            placeholder="Dialogue"
            aria-label="Dialogue"
            value={d.text}
            onChange={(e) =>
              scene({
                dialogue: s.dialogue.map((a) =>
                  a === d ? { ...a, text: e.target.value } : a,
                ),
              })
            }
          />
          <B
            tip="Remove line"
            onClick={() =>
              scene({ dialogue: s.dialogue.filter((a) => a !== d) })
            }
          >
            <Trash2 />
          </B>
        </div>
      ))}
    </div>
  );
}
