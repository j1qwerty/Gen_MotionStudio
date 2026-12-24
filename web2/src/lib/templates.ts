import type { ElementKind } from "../types";

export const REFERENCE_PREAMBLE = `import math

def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))

def lerp(a, b, t):
    return a + (b - a) * t

def ease_out(t):
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3

def ease_in_out(t):
    t = clamp(t)
    return t * t * (3.0 - 2.0 * t)

def spring_pop(t, damping=5.0, freq=12.0):
    t = max(0.0, t)
    return 1.0 - math.exp(-damping * t) * math.cos(freq * t)

def window(progress, start, dur):
    return clamp((progress - start) / max(dur, 1e-6))
`;

export const STARTER_CODE: Record<ElementKind, string> = {
  scene: `${REFERENCE_PREAMBLE}
def draw(canvas, t, progress, scene, api):
    api.clear("#0d0c18")
    p_in = ease_out(window(progress, 0.0, 0.25))
    for i in range(12):
        angle = t * 0.45 + i * math.pi * 2 / 12
        r = 180 + 55 * math.sin(t * 1.4 + i)
        x = 640 + r * math.cos(angle)
        y = 360 + r * math.sin(angle) * 0.65
        api.circle(x, y, 10 + (i % 4) * 5, "#8b5cf6", "#22d3ee")
    api.box(280, 260 + (1 - p_in) * 40, 720, 200, "#17152b", 24, "#1e1b38", "#8b5cf6", 3)
    title = scene.get("name", "MotionStudio Scene")
    api.text(title, 640, 360 + (1 - p_in) * 40, 52, "#f4f4f6", True, "center")
    api.text("Code Motion Graphics Engine", 640, 412 + (1 - p_in) * 40, 24, "#22d3ee", False, "center")
`,
  character: `${REFERENCE_PREAMBLE}
def is_blinking(t):
    return (t % 3.6) > 3.45

def draw(canvas, t, progress, scene, api):
    bob = math.sin(t * 2.8) * 14
    cx, cy = 640, 370 + bob
    # Shadow
    api.circle(640, 595, 90 - bob * 0.5, "#151226")
    # Body
    api.circle(cx, cy + 90, 118, "#8b5cf6", "#5b21b6", "#24193f", 6)
    # Head
    api.circle(cx, cy - 35, 110, "#fde6d8", "#f5cbb3", "#24193f", 6)
    # Ears / tuft
    api.circle(cx - 88, cy - 98, 28, "#f5cbb3", "", "#24193f", 5)
    api.circle(cx + 88, cy - 98, 28, "#f5cbb3", "", "#24193f", 5)
    # Eyes
    blink = is_blinking(t)
    look_x = math.sin(t * 1.3) * 6
    for ex in [cx - 38, cx + 38]:
        if blink:
            api.line(ex - 16, cy - 42, ex + 16, cy - 42, "#24193f", 6)
        else:
            api.circle(ex, cy - 42, 20, "#ffffff", "", "#24193f", 4)
            api.circle(ex + look_x, cy - 40, 10, "#1d1633")
            api.circle(ex + look_x - 3, cy - 44, 3.5, "#ffffff")
    # Smile
    api.line(cx - 22, cy - 5, cx, cy + 10, "#24193f", 6)
    api.line(cx, cy + 10, cx + 22, cy - 5, "#24193f", 6)
    # Waving arm
    wave = math.sin(t * 5.0) * 28
    api.line(cx + 105, cy + 65, cx + 175, cy + 10 + wave, "#8b5cf6", 22)
    api.circle(cx + 175, cy + 10 + wave, 18, "#fde6d8", "", "#24193f", 4)
`,
  style: `${REFERENCE_PREAMBLE}
def draw(canvas, t, progress, scene, api):
    api.clear("#120f24")
    colors = ["#2b1e4d", "#5b3b8a", "#22d3ee", "#f472b6"]
    for i in range(8):
        r = 760 - i * 82 + 18 * math.sin(t * 0.8 + i)
        api.circle(1080, 320, r, colors[i % len(colors)])
    for j in range(6):
        y = 110 + j * 95 + math.sin(t + j) * 8
        api.line(60, y, 520, y, "rgba(255,255,255,0.12)", 2)
`,
  palette: `import math

COLORS = ["#0f172a", "#38bdf8", "#818cf8", "#f472b6", "#f8fafc"]

def draw(canvas, t, progress, scene, api):
    api.clear(COLORS[0])
    w = 1280 / len(COLORS)
    for i in range(len(COLORS)):
        bob = math.sin(t * 2.0 + i * 0.7) * 14
        api.box(i * w + 16, 120 + bob, w - 32, 420, COLORS[i], 20)
        api.text(COLORS[i], i * w + w / 2, 610, 26, "#f8fafc", True, "center")
`,
  animation: `import math

def animate(t, progress, scene):
    a = progress * math.pi * 2.0
    bounce = abs(math.sin(a * 1.5))
    return {
        "x": 6.0 * math.sin(a),
        "y": -9.0 * bounce,
        "rotation": 8.0 * math.sin(a),
        "scale": 1.0 + 0.08 * math.sin(a * 2.0),
        "opacity": 1.0,
    }
`,
  effect: `import math

def draw(canvas, t, progress, scene, api):
    for i in range(22):
        angle = (2.0 * math.pi * i / 22.0) + t * 0.9
        radius = 210 + 70 * math.sin(i * 1.7 + t * 2.6)
        x = 640 + radius * math.cos(angle)
        y = 360 + radius * math.sin(angle) * 0.65
        size = 4 + (i % 5) * 3
        color = "#22d3ee" if i % 2 == 0 else "#f472b6"
        api.circle(x, y, size, color)
`,
  sound: `def score(cue, api):
    scale = [261.63, 329.63, 392.00, 493.88, 523.25, 392.00, 329.63, 293.66]
    dur = max(1.0, float(cue.get("duration", 8.0)))
    step = 0.45
    count = int(dur / step)
    for i in range(count):
        hz = scale[i % len(scale)]
        api.note(i * step, step * 1.15, hz, 0.20)
        if i % 4 == 0:
            api.note(i * step, step * 3.0, hz / 2.0, 0.14)
`,
  dialogue: `import math

def draw(canvas, t, progress, scene, api):
    api.clear("#0f111a")
    api.box(140, 440, 1000, 190, "#1c1f30", 24, "#252942", "#14b8a6", 3)
    api.text("NARRATOR", 190, 495, 22, "#14b8a6", True, "left")
    api.text("Every great story starts with a single frame.", 190, 555, 34, "#f4f4f6", False, "left")
    bar_w = 900 * progress
    api.rect(190, 595, bar_w, 6, "#14b8a6")
`,
  snippet: `${REFERENCE_PREAMBLE}
def draw_badge(api, x, y, label, color="#8b5cf6"):
    api.box(x, y, 220, 56, color, 28)
    api.text(label, x + 110, y + 36, 22, "#ffffff", True, "center")

def draw(canvas, t, progress, scene, api):
    api.clear("#0e0e14")
    p = ease_out(window(progress, 0.0, 0.3))
    draw_badge(api, 530, 332 + (1 - p) * 30, "REUSABLE HELPER", "#8b5cf6")
`,
};

export type LintIssue = { line: number; message: string };

const FORBIDDEN_PATTERNS: [RegExp, string][] = [
  [/^\s*import\s+(?!math\b)/, "Only `import math` is allowed in the sandbox."],
  [/^\s*from\s+(?!math\b)/, "Only `from math import ...` is allowed in the sandbox."],
  [/^\s*class\s+/, "Classes are disallowed in the sandbox; use functions & dicts."],
  [/\blambda\b/, "Lambda expressions are disallowed; use `def` helpers."],
  [/\b(open|exec|eval|__import__|compile|globals|locals)\s*\(/, "Unsafe builtin call blocked by sandbox."],
];

/** Quick client-side AST-lite linter hints (ADD-18). */
export function lintPythonCode(code: string, expectedKind: "draw" | "motion" | "audio"): LintIssue[] {
  const issues: LintIssue[] = [];
  if (!code.trim()) return issues;

  const lines = code.split(/\r?\n/);
  lines.forEach((text, i) => {
    const stripped = text.trim();
    if (stripped.startsWith("#")) return;
    for (const [re, message] of FORBIDDEN_PATTERNS) {
      if (re.test(text)) {
        issues.push({ line: i + 1, message });
      }
    }
  });

  if (expectedKind === "draw" && !/def\s+draw\s*\(/.test(code)) {
    issues.push({ line: 1, message: "Missing entry point: `def draw(canvas, t, progress, scene, api):`" });
  } else if (expectedKind === "motion" && !/def\s+animate\s*\(/.test(code)) {
    issues.push({ line: 1, message: "Missing entry point: `def animate(t, progress, scene):`" });
  } else if (expectedKind === "audio" && !/def\s+score\s*\(/.test(code)) {
    issues.push({ line: 1, message: "Missing entry point: `def score(cue, api):`" });
  }

  return issues.slice(0, 6);
}
