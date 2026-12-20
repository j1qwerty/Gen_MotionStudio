import {
  type Project,
  type Layer,
  type Scene,
  type Cue,
  type LibraryElement,
  type Preset,
  layer,
  line,
  uid,
} from "./model";
import sky from "./film/sky.py?raw";
import ranges from "./film/ranges.py?raw";
import forest from "./film/forest.py?raw";
import titles from "./film/titles.py?raw";
import score from "./film/score.py?raw";

export function blankScene(name = "New scene"): Scene {
  return {
    id: uid(),
    name,
    code: "",
    duration: 6,
    background: "#182032",
    style: "",
    styles: [],
    camera: "Still",
    transition: "Cut",
    prompt: "",
    voice: "",
    caption: "",
    layers: [],
    dialogue: [],
  };
}
export function blankProject(name = "Untitled project"): Project {
  return {
    version: 1,
    id: uid(),
    name,
    tags: [],
    archived: false,
    width: 1920,
    height: 1080,
    fps: 30,
    mode: "mixed",
    code: "",
    styles: [],
    scenes: [blankScene("Opening")],
    audio: [],
    characters: [],
    presets: [],
    templates: [],
    markers: [],
    speech: false,
    captions: false,
    voice: "",
  };
}
export function cue(name: string, scene = "", duration = 6): Cue {
  return {
    id: uid(),
    name,
    scene,
    duration,
    kind: "music",
    src: "",
    start: 0,
    trim: 0,
    volume: 0.8,
    fade: 0,
    loop: false,
    muted: false,
    prompt: {},
    code: "",
  };
}
export const codeLayer = (name: string, code: string): Layer => ({
  ...layer("character", "", name),
  size: 100,
  code,
});
const shots = [
  [
    "Golden Hour",
    "SOLSTICE",
    "A MOTION STUDY",
    827,
    "#e75a42 #ffd28a #fff4b1 #ed9454 #d46038 #983f38 #50283a #171728 #ffaf5b",
  ],
  [
    "Misty Peaks",
    "DRIFT",
    "INTO THE MIST",
    420,
    "#20526b #bdecd1 #fff9c5 #74b2ac #548e91 #286977 #194356 #0b1e31 #92d2bf",
  ],
  [
    "Twilight",
    "DUSK",
    "FADING LIGHT",
    872,
    "#593580 #ff9c83 #ffccab #bc6684 #854977 #542e68 #361e4f #17142e #dd8094",
  ],
  [
    "Nightfall",
    "STILL",
    "UNDER THE STARS",
    434,
    "#091533 #4364ab #e1f5ff #335592 #263d79 #1c2956 #111c40 #080e21 #546fb7",
  ],
] as const;
export function sample() {
  const p = blankProject("Solstice");
  p.scenes = shots.map(([name, title, subtitle, x, palette], i) => {
    const colors = palette.split(" ");
    const head =
      "colors = " +
      JSON.stringify(colors) +
      "\nsun_x = " +
      x +
      "\nreverse = " +
      (i % 2) +
      "\nnight = " +
      (i > 1 ? "True" : "False") +
      "\n\n";
    return {
      ...blankScene(name),
      transition: i ? ("Fade" as const) : ("Cut" as const),
      background: colors[0],
      prompt:
        "A cinematic paper-cut mountain lake at " +
        name.toLowerCase() +
        ". Build atmospheric depth with a glowing sky, drifting ridges, animated lake reflections, foreground pine silhouettes, birds and a widely tracked cream title. Use the palette " +
        palette +
        ".",
      code: head + sky,
      layers: [
        codeLayer("Mountain range", head + ranges),
        codeLayer("Forest & birds", head + forest),
        codeLayer(
          "Title · " + title,
          'title = "' + title + '"\nsubtitle = "' + subtitle + '"\n\n' + titles,
        ),
      ],
    };
  });
  p.audio = [
    {
      ...cue("Solar Echoes", "", 24),
      code: score,
      fade: 0.6,
      prompt: {
        mood: "Airy arpeggios over a soft bass, answering the four landscapes.",
      },
    },
  ];
  return p;
}

export function cloneScene(s: Scene, name = s.name + " copy"): Scene {
  return {
    ...structuredClone(s),
    id: uid(),
    name,
    layers: s.layers.map((l) => ({ ...l, id: uid() })),
    dialogue: s.dialogue.map((d) => ({ ...d, id: uid() })),
  };
}
export function place(
  p: Project,
  i: number,
  selected: string,
  e: LibraryElement,
  background = false,
) {
  const doc = structuredClone(p),
    s = doc.scenes[i],
    d = e.data || {};
  let focus = "",
    index = i;
  const target = s.layers.find((l) => l.id === selected) ?? s.layers.at(-1);
  if (e.kind === "scene") {
    const next = blankScene(e.name);
    const saved = d.astraScene;
    if (saved) {
      const imported = cloneScene(saved, e.name);
      const refs = new Map<string, string>();
      for (const field of ["presets", "styles"] as const)
        for (const obj of d[field] || []) {
          const id = uid();
          refs.set(obj.id, id);
          doc[field].push({ ...obj, id });
        }
      imported.style = refs.get(imported.style) || "";
      imported.styles = imported.styles
        .map((id) => refs.get(id) || "")
        .filter(Boolean);
      for (const l of imported.layers) {
        l.motion = refs.get(l.motion) || "";
        l.effect = refs.get(l.effect) || "";
      }
      Object.assign(next, imported);
    } else
      Object.assign(next, {
        duration: d.duration || 6,
        background: d.background || next.background,
        camera: d.camera || "Still",
        transition: d.transition || "Cut",
        prompt: e.description,
      });
    next.code = e.code;
    doc.scenes.splice(++index, 0, next);
  } else if (e.kind === "style" || e.kind === "palette") {
    const id = uid(),
      colors = d.colors || [];
    const bg = d.background || colors[0] || s.background;
    doc.styles.push({
      id,
      name: e.name,
      background: bg,
      colors,
      description: e.description,
      font: ["Georgia", "Arial", "Impact"].includes(d.font) ? d.font : "Arial",
      guidance: d.guidance || "",
      source: e.id,
      code: e.kind === "style" ? e.code : "",
    });
    if (e.kind === "palette" && s.style) s.styles = [...s.styles, id];
    else {
      s.style = id;
      s.background = bg;
    }
  } else if (e.kind === "sound") {
    const c = {
      ...cue(e.name, s.id, Math.min(180, d.duration || s.duration)),
      kind: ["music", "voice", "sound"].includes(d.kind) ? d.kind : "music",
      src: d.src || "",
      code: e.code,
      loop: !!d.loop,
      prompt: { instructions: e.prompt, origin: e.id },
    };
    doc.audio.push(c);
    focus = c.id;
  } else if (e.kind === "dialogue") {
    const rows = d.lines || [];
    if (!rows.length)
      throw Error("Add dialogue lines before inserting this script.");
    for (const a of rows)
      s.dialogue.push({
        ...line(a.text || "", a.speaker || "", +a.start || 0),
        direction: a.direction || "",
        voice: a.voice || "",
      });
  } else if (e.kind === "animation" || e.kind === "effect") {
    if (!target)
      throw Error("Add a layer to this scene before applying a preset.");
    const kind = e.kind === "animation" ? "motion" : "effect";
    const preset: Preset = {
      id: uid(),
      name: e.name,
      kind,
      action: kind === "motion" ? "Keyframes" : "Glow",
      duration: d.duration || 2,
      delay: d.delay || 0,
      easing: d.easing || "linear",
      intensity: d.intensity ?? 1,
      loop: !!d.loop,
      frames: d.frames || [],
      code: e.code,
    };
    doc.presets.push(preset);
    target[kind] = preset.id;
    focus = target.id;
  } else if (background) {
    s.code = runnable(e.code);
    s.background = d.background || s.background;
  } else {
    const l = {
      ...codeLayer(e.name, e.kind === "snippet" ? runnable(e.code) : e.code),
      origin: e.id,
      src: d.src || "",
      size: e.kind === "character" ? d.size || (e.code ? 100 : 45) : 100,
    };
    if (
      d.type &&
      ["text", "box", "circle", "image", "video"].includes(d.type)
    ) {
      l.type = d.type;
      l.text = d.text || "";
      l.font = d.font || "Arial";
      l.color = d.color || "#ffffff";
    }
    if (!l.src && !l.code && l.type === "character")
      throw Error("Add image art or draw code first.");
    s.layers.push(l);
    focus = l.id;
  }
  return { doc, index, focus };
}

// Built-in fragments supply a component function, so give it a drawing entry
// point when it is previewed or placed. Keep the library source portable.
export function runnable(code: string) {
  if (/def draw\s*\(/.test(code)) return code;
  const examples: Record<string, string> = {
    draw_paper_card: "api, 320, 155, 640, 410",
    draw_tape: "api, 640, 360, 490, 130",
    draw_pill: 'api, 640, 360, "MotionStudio", 64',
    draw_stage: "api, t",
  };
  const name = Object.keys(examples).find((x) =>
    code.includes("def " + x + "("),
  );
  return name
    ? code +
        "\n\ndef draw(canvas, t, progress, scene, api):\n    " +
        name +
        "(" +
        examples[name] +
        ")\n"
    : code;
}
