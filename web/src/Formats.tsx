import { useState } from "react";
import { BookmarkPlus, Plus } from "lucide-react";
import {
  uid,
  layer,
  lengthOf,
  startOf,
  type Project,
  type StoryPlan,
} from "./model";
import { useStudio } from "./studio";
import { B, F, Input, Modal, Num, Select, Tip, notice } from "./ui";

type FormatValues = Pick<
  Project,
  "width" | "height" | "fps" | "quality" | "crf"
>;
type Profile = FormatValues & { title: string };
const profile = (
  title: string,
  width: number,
  height: number,
  fps = 30,
): Profile => ({ title, width, height, fps, quality: "high", crf: null });
const profiles = [
  profile("YouTube · Full HD", 1920, 1080),
  profile("Shorts / Reels / TikTok", 1080, 1920),
  profile("Instagram · portrait feed", 1080, 1350),
  profile("Square feed", 1080, 1080),
  profile("LinkedIn / Facebook · landscape", 1920, 1080),
  profile("Stories · vertical HD", 720, 1280),
  profile("Pinterest · 2∶3", 1000, 1500),
  profile("YouTube · 4K", 3840, 2160),
  profile("Vertical · 4K", 2160, 3840),
  profile("QHD · 60 fps", 2560, 1440, 60),
  profile("Cinema · widescreen", 2560, 1080, 24),
  profile("Preview · HD", 1280, 720),
  profile("Classic · 4∶3", 1440, 1080),
  profile("Small preview", 854, 480),
];
export function planFor(p: Project): StoryPlan {
  return (
    p.plan ?? {
      brief: "",
      script: "",
      targetSeconds: Math.min(3600, Math.max(1, Math.round(lengthOf(p)))),
      language: "English",
      refs: [],
      notes: [],
    }
  );
}
export const family = (p: Project) => p.seriesId || p.id;
export const stories = (p: Project, all: Project[]) => [
  p,
  ...all.filter((a) => a.id !== p.id && !a.archived && family(a) === family(p)),
];
function optionsOf(v: FormatValues): FormatValues {
  return {
    width: v.width,
    height: v.height,
    fps: v.fps,
    quality: v.quality ?? "auto",
    crf: v.crf ?? null,
  };
}
export function Format({
  v,
  set,
}: {
  v: FormatValues;
  set: (next: FormatValues) => void;
}) {
  const [custom, update] = useState<Profile[]>(() => {
    try {
      return JSON.parse(localStorage.studioProfiles || "[]");
    } catch {
      return [];
    }
  });
  const [name, rename] = useState("");
  const list = [...custom, ...profiles];
  const matches = (x: Profile) =>
    x.width === v.width && x.height === v.height && v.fps === x.fps;
  const [last, pick] = useState("");
  const exact = list.findIndex((x) => matches(x) && x.title === last);
  const selected =
    exact >= 0
      ? exact
      : list.findIndex(
          (x) => matches(x) && x.quality === v.quality && x.crf === v.crf,
        );
  const change = (patch: Partial<FormatValues>) =>
    set({ ...optionsOf(v), ...patch });
  return (
    <div className="stack formatControls">
      <F label="Canvas preset">
        <select
          aria-label="Canvas preset"
          value={selected}
          onChange={(e) => {
            const item = list[Number(e.target.value)];
            if (item) {
              pick(item.title);
              set(optionsOf(item));
            }
          }}
        >
          <option value={-1} disabled>
            Custom dimensions
          </option>
          {list.map((x, i) => (
            <option value={i} key={i}>
              {x.title} · {x.width} × {x.height}
            </option>
          ))}
        </select>
      </F>
      <div className="formatSizes">
        <Num
          label="Width"
          value={v.width}
          min={2}
          max={7680}
          step={2}
          set={(width) => {
            if (width % 2 === 0) change({ width });
          }}
        />
        <Num
          label="Height"
          value={v.height}
          min={2}
          max={4320}
          step={2}
          set={(height) => {
            if (height % 2 === 0) change({ height });
          }}
        />
        <Num
          label="FPS"
          min={1}
          max={120}
          step={1}
          value={v.fps}
          set={(fps) => {
            if (Number.isInteger(fps)) change({ fps });
          }}
        />
      </div>
      <small>
        Use even dimensions. Output is {v.width} × {v.height} at {v.fps} fps.
      </small>
      <div className="pair">
        <Select
          label="H.264 quality"
          options={[
            ["auto", "Automatic"],
            ["draft", "Draft · quick"],
            ["high", "High quality"],
            ["master", "Master · slow"],
          ]}
          value={v.quality || "auto"}
          set={(quality) => change({ quality, crf: null })}
        />
        <F
          label={
            <>
              Custom CRF{" "}
              <Tip>
                Lower values preserve more detail and produce larger files.
                Leave blank to use the quality preset.
              </Tip>
            </>
          }
        >
          <input
            type="number"
            min={0}
            max={51}
            aria-label="Custom CRF"
            placeholder="Use preset"
            value={v.crf ?? ""}
            onChange={(e) => {
              const n = e.target.valueAsNumber;
              if (!e.target.value) change({ crf: null });
              else if (Number.isInteger(n) && n >= 0 && n <= 51)
                change({ crf: n });
            }}
          />
        </F>
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder="Name a custom preset"
          aria-label="Custom preset name"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <B
          className="bordered"
          disabled={!name.trim()}
          onClick={() => {
            const title = name.trim(),
              next = [
                { title, ...optionsOf(v) },
                ...custom.filter((t) => t.title !== title),
              ];
            localStorage.studioProfiles = JSON.stringify(next);
            update(next);
            pick(title);
            rename("");
            notice("Preset saved on this device");
          }}
        >
          <BookmarkPlus /> Save preset
        </B>
      </div>
    </div>
  );
}

export function NewStory({ newProject }: { newProject: boolean }) {
  const { p, projects, create, open } = useStudio();
  const [series, projectName] = useState(
    newProject ? "" : p.seriesName || p.name,
  );
  const [name, title] = useState(
    newProject ? "Story 1" : "Story " + (stories(p, projects).length + 1),
  );
  const [format, settings] = useState<FormatValues>(
    optionsOf(newProject ? profiles[0] : p),
  );
  const [duration, target] = useState(
    newProject ? 30 : planFor(p).targetSeconds,
  );
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function submit() {
    wait(true);
    fail("");
    const id = uid();
    const video: Project = {
      version: 1,
      id,
      seriesId: newProject ? id : family(p),
      seriesName: series.trim(),
      name: name.trim(),
      archived: false,
      mode: "mixed",
      tags: [],
      styles: p.styles,
      characters: p.characters,
      presets: p.presets,
      templates: p.templates,
      ...format,
      markers: [],
      audio: [],
      speech: false,
      voice: p.voice,
      captions: false,
      captionStyles: p.captionStyles,
      captionStyle: p.captionStyle,
      plan: {
        brief: "",
        script: "",
        language: newProject ? "English" : planFor(p).language,
        targetSeconds: duration,
        refs: [],
        notes: [],
      },
      scenes: [
        {
          id: uid(),
          name: "Opening",
          part: "Opening",
          duration,
          background: "#262433",
          camera: "Still",
          transition: "Cut",
          style: "",
          styles: [],
          dialogue: [],
          layers: [{ ...layer("text"), text: name.trim() }],
          voice: "",
          caption: "",
          prompt: "",
        },
      ],
    };
    try {
      await create(video);
    } catch (e) {
      fail(String(e));
      wait(false);
    }
  }
  return (
    <Modal
      title={newProject ? "New project" : "New story in " + series}
      close={() => open("")}
    >
      <div className="stack">
        {newProject && (
          <Input
            autoFocus
            label="Project name"
            value={series}
            maxLength={250}
            placeholder="e.g. Field notes"
            set={projectName}
          />
        )}
        <Input label="Video title" value={name} set={title} />
        <div className="pair">
          <Select
            label="Length"
            value={String(duration)}
            options={Array.from(
              new Set([
                15,
                30,
                60,
                90,
                180,
                300,
                600,
                1200,
                1800,
                3600,
                duration,
              ]),
            ).map(
              (n) =>
                [
                  String(n),
                  n <= 90
                    ? "Short · " + n + " sec"
                    : "Long · " + Number((n / 60).toFixed(1)) + " min",
                ] as [string, string],
            )}
            set={(v) => target(+v)}
          />
          <Num
            label="Target seconds"
            min={1}
            max={3600}
            step={1}
            value={duration}
            set={(n) => target(Math.round(n))}
          />
        </div>
        <Format v={format} set={settings} />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <B
          className="primary"
          disabled={busy || !series.trim() || !name.trim()}
          onClick={submit}
        >
          <Plus />
          {busy ? "Creating…" : newProject ? "Create project" : "Create story"}
        </B>
      </div>
    </Modal>
  );
}

export function currentPart(p: Project, i: number) {
  const left = Math.max(
    0,
    p.scenes.findLastIndex((s, n) => n <= i && !!s.part?.trim()),
  );
  const right = p.scenes.findIndex((s, n) => n > i && !!s.part?.trim());
  const from = startOf(p, left),
    to = right < 0 ? lengthOf(p) : startOf(p, right);
  const scenes = p.scenes.slice(left, right < 0 ? undefined : right);
  const audio = p.audio.flatMap((a) => {
    if (a.scene) return scenes.some((s) => s.id === a.scene) ? [a] : [];
    const cut = Math.max(0, from - a.start),
      duration = Math.min(to, a.start + a.duration) - Math.max(from, a.start);
    return duration <= 0
      ? []
      : [
          {
            ...a,
            trim: a.trim + cut,
            start: Math.max(0, a.start - from),
            duration,
          },
        ];
  });
  const shift = <T extends { start: number; end: number }>(c: T) => ({
    ...c,
    start: Math.max(0, c.start - from),
    end: Math.min(to, c.end) - from,
  });
  const overlaps = (c: { start: number; end: number }) =>
    c.end > from && c.start < to;
  return {
    ...p,
    scenes,
    audio,
    markers: p.markers.filter((n) => n >= from && n < to).map((n) => n - from),
    captionCues: p.captionCues
      ?.filter(overlaps)
      .map((c) => ({
        ...shift(c),
        words: c.words.filter(overlaps).map(shift),
      })),
  };
}
