"""Library element model, prompt system, palette generator (studio-prompt.md sections 4-8)."""
from __future__ import annotations

import colorsys
import io
import random
import re
from datetime import datetime, timezone

KINDS = ["style", "palette", "character", "scene", "animation", "effect", "sound", "dialogue", "snippet"]

KIND_LABELS = {
    "style": "Art style",
    "palette": "Color palette",
    "character": "Character",
    "scene": "Scene template",
    "animation": "Animation (motion preset)",
    "effect": "Effect",
    "sound": "Sound",
    "dialogue": "Dialogue script",
    "snippet": "Code snippet",
}

CODE_KIND = {"animation": "motion", "sound": "audio"}


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def element(kind, name, *, code="", prompt="", data=None, tags=(), description="", origin="user", source=""):
    """Create a well-formed library element dict."""
    assert kind in KINDS, kind
    return {
        "id": None,  # assigned by the API layer
        "kind": kind,
        "name": str(name)[:80],
        "tags": [str(t)[:24] for t in tags][:12],
        "description": str(description)[:2000],
        "prompt": str(prompt)[:64000],
        "code": str(code)[:64000],
        "data": data if isinstance(data, dict) else {},
        "origin": origin,
        "source": str(source)[:120],
        "created": now(),
        "updated": now(),
        "version": 1,
    }


# --- Prompt system (studio-prompt.md section 7) -----------------------------


def code_contract(kind="draw"):
    """Normative code contract embedded in every prompt (REQ PROMPT-1)."""
    entry = {
        "motion": "def animate(t, progress, scene):  # return {x, y, rotation, scale, opacity}",
        "audio": "def score(cue, api):  # api.note(start, duration, hz, volume)",
    }.get(kind, "def draw(canvas, t, progress, scene, api):  # paint one 1280x720 frame")
    return f"""## Code contract (MotionStudio code engine)

Entry point:
```python
{entry}
```

- `t` is time in seconds inside the current scene, `progress` is normalized 0..1 across the scene, `scene` is a dict with `name, duration, index, total, style, prompt, voice, caption, dialogue`.
- The canvas is 1280x720, coordinates 0..1280 left-to-right and 0..720 top-to-bottom.
- Drawing API on `canvas`/`api`: `clear(color)`, `rect(x,y,w,h,color)`, `box(x,y,w,h,color,radius=12,fill2='',stroke='',stroke_width=4)`, `paper(x,y,w,h,color,angle=0)`, `circle(x,y,r,color,fill2='',stroke='',stroke_width=4)`, `line(x1,y1,x2,y2,color,width=3)`, `polygon(points,color)`, `text(s,x,y,size=28,color='#29253B',bold=False,align='left')`, `image(src,x,y,w,h,angle=0)` where src must be `/art/<file>` or `/media/<file>`, transforms `save(), restore(), translate(x,y), rotate(angle,cx=0,cy=0), scale(x,y)`, and audio `note(start,duration,hz,volume)` (score programs only).
- Optional gradient: pass `fill2` on `box`/`circle` for a two-stop vertical gradient; pass `stroke` + `stroke_width` for an outline.
- Language subset: plain Python; the only import allowed is `import math`. No classes, comprehensions, lambdas, f-strings with format specs outside the whitelist, file or network access. Keep it deterministic: identical inputs must produce identical frames.
- Sandbox limits: programs run out-of-process with a 7-second batch budget, at most 1,500 drawing operations per frame, 1,500 notes, 64,000 characters of source. Stay well under the limits.
- House motion language: prefer easing helpers such as `def ease_out(t): return 1-(1-t)**3`, damped springs `def spring(t, k=0.55): return math.exp(-3*t)*math.cos(k*10*t)`, timing windows `def window(p, start, dur): return max(0.0, min(1.0, (p-start)/max(dur,1e-6)))`, and stagger loops over lists. Reuse `def draw_<thing>(api, x, y, t, p)` component helpers.
- Output rules: produce a single Python code block only. No prose outside the code block, no explanations, no markdown fences beyond the single code block."""


# REQ PROMPT-1 / prompt anatomy section 7.2 item 1: every prompt opens with
# the role statement so any external tool can produce valid code standalone.
ROLE_LINE = (
    "You are a motion graphics programmer working with the MotionStudio code engine."
)


def _context_block(facts: dict):
    lines = [f"- {k}: {v}" for k, v in facts.items() if v not in (None, "", [], ())]
    return "## Context\n" + "\n".join(lines) if lines else ""


def build_prompt(kind, *, action="create", instructions="", data=None, code="", context=None, element_name=""):
    """Element prompt per the normative template (section 7.2)."""
    k = CODE_KIND.get(kind, "draw")
    label = KIND_LABELS.get(kind, kind)
    parts = [ROLE_LINE, f"# Task: {label} — {action}"]
    if element_name:
        parts.append(f"Element: {element_name}")
    if instructions:
        parts.append(f"## Instructions\n{instructions}")
    if kind == "palette":
        parts.append('Include a top-level colors = ["#123456", "#abcdef"] list using your chosen six-digit hex colors on one line. Use it to draw the swatches.')
    parts.append(code_contract(k))
    facts = {}
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, (str, int, float, bool)):
                facts[key] = value
            elif isinstance(value, list) and len(str(value)) < 400:
                facts[key] = value
    if context:
        facts.update({a: b for a, b in context.items() if b})
    ctx = _context_block(facts)
    if ctx:
        parts.append(ctx)
    if code and action in ("revise", "extend"):
        parts.append("## Existing code (modify this source)\n```python\n" + code + "\n```")
    parts.append(
        "Return the complete Python program that defines the required entry point exactly once."
    )
    return "\n\n".join(parts)


def scene_prompt(project, scene, instructions=""):
    """Scene prompt: scene selections, timing, dialogue, transitions, code (7.1)."""
    styles = {a["id"]: a for a in project.get("styles", [])}
    chosen = [styles.get(scene.get("style", ""))] + [styles.get(i) for i in scene.get("styles", []) or []]
    chosen = [a for a in chosen if a]
    facts = {
        "project": project.get("name"),
        "format": f"{project.get('width')}x{project.get('height')} at {project.get('fps')} fps",
        "scene name": scene.get("name"),
        "scene index / total scenes": f"{scene.get('index', 0) + 1 if isinstance(scene.get('index'), int) else '?'} of {len(project.get('scenes', []))}",
        "duration (s)": scene.get("duration"),
        "camera": scene.get("camera"),
        "transition": scene.get("transition"),
        "art styles": ", ".join(a["name"] for a in chosen) or None,
        "style guidance": " | ".join(a.get("guidance", "") for a in chosen if a.get("guidance")) or None,
        "palette": ", ".join(c for a in chosen for c in a.get("colors", [])[:6]) or None,
        "narration": scene.get("voice") or None,
        "caption": scene.get("caption") or None,
    }
    layers = scene.get("layers", [])
    if layers:
        facts["layers"] = "; ".join(
            f"{l.get('name','layer')} ({l.get('type')}, {l.get('size')}% size, pos {round(l.get('x', 0))},{round(l.get('y', 0))})"
            for l in layers[:12]
        )
    dialogue = scene.get("dialogue", []) or []
    if dialogue:
        facts["dialogue"] = "; ".join(
            f"[{d.get('speaker', 'voice')} at {d.get('start', 0)}s] {d.get('text', '')}" for d in dialogue[:12]
        )
    parts = [ROLE_LINE, "# Task: Scene — create", code_contract("draw"), _context_block(facts)]
    if scene.get("code"):
        parts.append("## Existing scene code (modify this source)\n```python\n" + scene["code"] + "\n```")
    if instructions:
        parts.append("## Instructions\n" + instructions)
    return "\n\n".join(p for p in parts if p)


def master_prompt(project, instructions=""):
    """Master video prompt: project settings + story + all scene selections (7.1)."""
    styles = {a["id"]: a for a in project.get("styles", [])}
    presets = {a["id"]: a for a in project.get("presets", [])}
    scenes = []
    for i, s in enumerate(project.get("scenes", [])):
        chosen = [styles.get(s.get("style", ""))] + [styles.get(x) for x in s.get("styles", []) or []]
        chosen = [a for a in chosen if a]
        anims = {presets[l[k]]["name"] for l in s.get("layers", []) for k in ("motion", "effect") if l.get(k) and l.get(k) in presets}
        lines = s.get("dialogue", []) or []
        dialogue = " ".join(f"[{d.get('speaker', '')}] {d.get('text', '')}" for d in lines)
        scenes.append(
            {
                "scene": s.get("name"),
                "duration (s)": s.get("duration"),
                "camera": s.get("camera"),
                "transition": s.get("transition"),
                "art styles": ", ".join(a["name"] for a in chosen) or "default",
                "palette": ", ".join(c for a in chosen for c in a.get("colors", [])[:6]) or None,
                "animations/effects": ", ".join(sorted(anims)) or None,
                "narration": s.get("voice") or None,
                "dialogue": dialogue or None,
            }
        )
    audio = ", ".join(
        f"{c.get('name')} ({c.get('kind')}, vol {c.get('volume')}, at {c.get('start')}s)"
        for c in project.get("audio", [])[:12]
    )
    facts = {
        "project": project.get("name"),
        "format": f"{project.get('width')}x{project.get('height')} at {project.get('fps')} fps",
        "total duration (s)": round(sum(s.get("duration", 0) for s in project.get("scenes", [])), 2),
        "scenes": len(project.get("scenes", [])),
        "captions": "burned in" if project.get("captions") else "off",
        "narration": project.get("voice") or None,
        "music/audio cues": audio or None,
    }
    parts = [
        ROLE_LINE,
        "# Task: Full motion video — create",
        code_contract("draw"),
        _context_block(facts),
        "## Storyboard (every scene in order)",
    ]
    for i, s in enumerate(scenes, 1):
        lines = [f"### Scene {i}"]
        for k, v in s.items():
            if v is not None:
                lines.append(f"- {k}: {v}")
        parts.append("\n".join(lines))
    if project.get("code"):
        parts.append("## Existing project-level code (the source to modify)\n```python\n" + project["code"] + "\n```")
    if instructions:
        parts.append("## Instructions\n" + instructions)
    parts.append(
        "Return one Python program whose `draw()` dispatches on `scene[\"index\"]` to paint every scene, "
        "using the shared palette and component helpers, matching the storyboard timing exactly."
    )
    return "\n\n".join(parts)


def dialogue_prompt(project, scene, instructions=""):
    facts = {
        "project": project.get("name"),
        "scene": scene.get("name"),
        "duration (s)": scene.get("duration"),
        "narration voice": scene.get("voice") or project.get("voice") or None,
        "characters in scene": ", ".join(l.get("name") for l in scene.get("layers", []) if l.get("type") == "character") or None,
        "existing dialogue": "; ".join(f"[{d.get('speaker')}] {d.get('text')}" for d in scene.get("dialogue", [])) or None,
    }
    parts = [
        ROLE_LINE,
        "# Task: Dialogue script — create for a motion video scene",
        "Write spoken dialogue lines for this scene. For each line provide: speaker, text (keep each line short enough to fit the scene), voice direction (tone, pace, emotion), and start time in seconds within the scene.",
        _context_block(facts),
    ]
    if instructions:
        parts.append("## Instructions\n" + instructions)
    parts.append(
        'Return JSON only, as an array: [{"speaker": str, "text": str, "direction": str, "start": number}]. No prose.'
    )
    return "\n\n".join(parts)


# --- Palette generator (studio-prompt.md section 5.1 / Phase 1) -------------


def _hsl_hex(h, s, l):
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360, l, s)
    return "#{:02x}{:02x}{:02x}".format(round(r * 255), round(g * 255), round(b * 255))


MOOD_HUES = {
    "calm": 200, "peaceful": 150, "nature": 110, "fresh": 95, "energetic": 30,
    "happy": 45, "warm": 25, "cozy": 20, "romantic": 340, "love": 350,
    "playful": 300, "fun": 275, "youth": 260, "dreamy": 230, "mysterious": 270,
    "dark": 220, "night": 235, "space": 250, "ocean": 195, "water": 190,
    "sky": 205, "sunset": 15, "sunrise": 35, "desert": 40, "retro": 285,
    "vintage": 20, "elegant": 0, "luxury": 330, "gold": 42, "royal": 265,
    "corporate": 215, "tech": 210, "future": 185, "cyber": 300, "neon": 315,
    "horror": 120, "spooky": 280, "halloween": 30, "christmas": 145, "spring": 120,
    "summer": 55, "autumn": 18, "fall": 22, "winter": 200, "candy": 320,
}
HARMONIES = {
    "analogous": [0, 30, -30],
    "complementary": [0, 180],
    "triadic": [0, 120, 240],
    "split": [0, 150, 210],
    "monochrome": [0, 8, -8],
}


def palette_from_mood(text, seed=None):
    words = re.findall(r"[a-z]+", str(text).lower())
    hue = next((MOOD_HUES[w] for w in words if w in MOOD_HUES), None)
    if hue is None:
        counts = {}
        for w, h in MOOD_HUES.items():
            for token in words:
                if w.startswith(token[:4]) and len(token) > 3:
                    counts[h] = counts.get(h, 0) + 1
        hue = max(counts, key=counts.get) if counts else (hash(text) % 360)
    rng = random.Random(seed if seed is not None else text)
    harmony = rng.choice(list(HARMONIES))
    offsets = HARMONIES[harmony]
    base_s = rng.uniform(0.35, 0.72)
    base_l = rng.uniform(0.42, 0.62)
    colors = [_hsl_hex(hue + o, base_s, base_l) for o in offsets]
    colors.append(_hsl_hex(hue, min(1.0, base_s + 0.25), 0.88))  # light tint
    colors.append(_hsl_hex(hue, max(0.18, base_s - 0.2), 0.16))  # dark anchor
    seen, out = set(), []
    for c in colors:
        if c not in seen:
            seen.add(c)
            out.append(c)
    return {
        "colors": out[:5],
        "harmony": harmony,
        "description": f"Generated from mood '{text}' using a {harmony} scheme around hue {hue}",
    }


def palette_from_image(data: bytes, k=5):
    """Extract a palette of dominant colors from image bytes."""
    from PIL import Image

    img = Image.open(io.BytesIO(data)).convert("RGB")
    img.thumbnail((96, 96))
    quant = img.quantize(colors=k)
    pal = (quant.getpalette() or [])[: k * 3]
    rgb_at = [tuple(pal[i * 3: i * 3 + 3]) for i in range(len(pal) // 3)]
    freq = {idx: cnt for cnt, idx in (quant.getcolors() or [])}
    order = sorted(range(len(rgb_at)), key=lambda i: -freq.get(i, 0))
    colors, seen = [], set()
    for i in order:
        if i >= len(rgb_at):
            continue
        r, g, b = rgb_at[i]
        c = "#{:02x}{:02x}{:02x}".format(r, g, b)
        if c not in seen:
            seen.add(c)
            colors.append(c)
        if len(colors) >= k:
            break
    return {
        "colors": colors,
        "harmony": "extracted",
        "description": "Extracted dominant colors from the source image",
    }


def palette_from_style(style: dict):
    base = [c for c in (style or {}).get("colors", []) if re.match(r"^#[0-9A-Fa-f]{6}$", str(c))]
    if not base:
        base = ["#29253B", "#FFFCF4"]
    rng = random.Random("|".join(base))
    hue = colorsys.rgb_to_hls(*[int(base[0][i: i + 2], 16) / 255 for i in (1, 3, 5)])[0] * 360
    extra = [_hsl_hex(hue + 150, 0.42, 0.58), _hsl_hex(hue + 210, 0.5, 0.3)]
    colors, seen = [], set()
    for c in base + extra:
        if c not in seen:
            seen.add(c)
            colors.append(c)
    return {
        "colors": colors[:6],
        "harmony": "style-derived",
        "description": f"Derived from style '{style.get('name', '')}'",
    }


def palette_prompt(colors, name, tags):
    data = {"colors": colors, "name": name, "tags": list(tags)}
    return build_prompt(
        "palette",
        action="create",
        instructions=(
            "Design a color palette for a motion graphics project. Keep exactly these colors: "
            + ", ".join(colors)
            + ". Use the first as the anchor. Colors are referenced directly in code as strings."
        ),
        data=data,
        context={"palette name": name},
    )


# --- Reference code per kind (REQ ELEM-3) -----------------------------------

REFERENCE_CODE = {}

REFERENCE_CODE["character"] = '''def draw(canvas, t, progress, scene, api):
    # A code-drawn character: idle bob, blinking, enter/exit choreography.
    P = {"skin": "#F2C6A0", "hair": "#3B2A20", "shirt": "#4E7BA6", "dark": "#29253B"}
    enter = min(1.0, progress * 3)
    exit_p = window(progress, 0.9)
    y = 400 - 14 * math.sin(t * 2 * math.pi) - 60 * (1 - ease_out(enter))
    x = 640 + 260 * (1 - ease_out(enter)) + 240 * exit_p
    blink = (t % 3.7) < 0.12
    api.save()
    api.translate(x, y)
    api.circle(0, -96, 58, P["skin"])                      # head
    api.circle(-20, -108, 8, P["dark"])                     # eyes
    api.circle(20, -108, 8 if not blink else 2, P["dark"])
    api.polygon([(-64, -84), (64, -84), (46, -30), (-46, -30)], P["shirt"])
    api.box(-34, -60, 24, 44, "#FFFCF4", 8)                # pocket detail
    api.restore()

def ease_out(t):
    return 1 - (1 - t) ** 3

def window(p, start, dur=0.1):
    return max(0.0, min(1.0, (p - start) / dur)) if dur > 0 else 1.0
'''

REFERENCE_CODE["animation"] = '''def animate(t, progress, scene):
    # Spring-pop entrance with a settle, then a gentle idle sway.
    def spring_pop(t, damping=0.55, freq=9.0):
        u = min(1.0, t)
        return math.exp(-damping * u * 6) * math.cos(freq * u * math.pi)
    enter = min(1.0, progress * 4)
    pop = spring_pop(enter)
    return {
        "x": 0.0,
        "y": (1 - enter) * 120 + 8 * math.sin(t * 2 * math.pi) * enter,
        "rotation": pop * 10,
        "scale": 0.6 + 0.45 * (1 - abs(pop)) * enter,
        "opacity": min(1.0, enter * 2),
    }
'''

REFERENCE_CODE["effect"] = '''def draw(canvas, t, progress, scene, api):
    # Particle shimmer: 40 drifting motes over the full frame.
    for i in range(40):
        seed = i * 137.5
        x = (seed * 9.3 + t * 30 * (0.5 + (i % 5) / 8)) % 1280
        y = ((seed * 7.7) % 720 + t * 18) % 720
        alpha = 0.4 + 0.6 * abs(math.sin(t * 2 + i))
        api.circle(x, y, 2 + (i % 3), "#F5E7C6")
    api.box(640 - 300, 300, 600, 120, "#FFFCF4", 16, stroke="#D1C7B7", stroke_width=3)
'''

REFERENCE_CODE["style"] = '''def draw(canvas, t, progress, scene, api):
    # Art-style preview card: paper background, tape strip, grid sample.
    api.clear("#F4EDDF")
    for i in range(5):
        api.line(240 + i * 200, 120, 240 + i * 200, 600, "#D1C7B7", 2)
    api.paper(300, 160, 680, 400, "#FFFCF4", -1)
    api.box(300, 140, 180, 40, "#E8B44C", 8)
    api.text("Style preview", 330, 400, 44, "#29253B", True)
    api.circle(880, 220, 48, "#4E7BA6")
    api.circle(960, 220, 48, "#B24C4C")
'''

REFERENCE_CODE["scene"] = '''def draw(canvas, t, progress, scene, api):
    # Scene dispatch across the whole video (house style, one draw()).
    i = scene["index"]
    api.clear("#F4EDDF")
    if i == 0:
        api.text(scene["name"], 640, 360, 64, "#29253B", True, "center")
    elif i == 1:
        api.box(440, 260, 400, 200, "#FFFCF4", 20)
        api.text("Scene two", 640, 360, 40, "#29253B", False, "center")
    # staggered list entrance
    for n in range(3):
        u = window(progress, 0.1 + n * 0.12, 0.3)
        api.circle(640 - 90 * (1 - ease_out(u)), 480 + 40 * n, 22, "#4E7BA6")

def window(p, start, dur=0.3):
    return max(0.0, min(1.0, (p - start) / dur))

def ease_out(t):
    return 1 - (1 - t) ** 3
'''

REFERENCE_CODE["sound"] = '''def score(cue, api):
    # Procedural ambient bed: soft arpeggio loop, 24 s.
    notes = [220.0, 277.2, 329.6, 415.3]
    for bar in range(8):
        for n, hz in enumerate(notes):
            api.note(bar * 3 + n * 0.75, 0.7, hz, 0.16)
            api.note(bar * 3 + n * 0.75, 0.7, hz / 2, 0.08)
    api.note(0, 24, 110, 0.05)
'''

REFERENCE_CODE["dialogue"] = '''# Dialogue is structured data, not code. Reference JSON:
[
  {"speaker": "Mara", "text": "The signal started three nights ago.", "direction": "curious, measured pace", "start": 0.5},
  {"speaker": "Bo", "text": "And nobody logged it?", "direction": "surprised, quick", "start": 3.2}
]
'''

REFERENCE_CODE["palette"] = '''colors = ["#F4EDDF", "#E8B44C", "#4E7BA6", "#B24C4C", "#29253B"]

def draw(canvas, t, progress, scene, api):
    width = 1280 / len(colors)
    for i, color in enumerate(colors):
        api.rect(i * width, 0, width + 1, 720, color)
        api.text(color, (i + .5) * width, 630, 26, "#ffffff", True, "center")
'''

REFERENCE_CODE["snippet"] = '''def draw_tape(api, x, y, w=90, h=26):
    # Reusable masking-tape strip component.
    api.save()
    api.translate(x, y)
    api.rotate(-4)
    api.box(-w / 2, -h / 2, w, h, "#EFE6D2", 4, stroke="#D9CDB5", stroke_width=2)
    api.restore()
'''


def reference_for(kind):
    """Reference prompt + code for an element kind (REQ ELEM-3)."""
    code = REFERENCE_CODE.get(kind) or REFERENCE_CODE["style"]
    prompt = build_prompt(
        kind,
        action="create",
        instructions=f"Create a new {KIND_LABELS.get(kind, kind)} following the reference structure exactly.",
        context={"reference": "the code below is the format and structure to follow"},
    )
    return {"kind": kind, "prompt": prompt, "code": code}
