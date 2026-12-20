"""Built-in starter assets (Phase 2, studio-prompt.md section 10).

Every asset ships with its detailed generation prompt and its final code,
visible in the library (REQ PROMPT-4, REQ ASSET-1/2). All code follows the
house motion language (REQ CODE-1) and passes the sandbox checker.
"""
from __future__ import annotations

import math
from . import elements
from .characters_builtin import character_assets


def _ease_block():
    return (
        "def ease_out(t):\n    return 1.0 - (1.0 - t) ** 3\n\n"
        "def ease_in_out(t):\n    return t * t * (3.0 - 2.0 * t)\n\n"
        "def window(p, start, dur):\n    u = (p - start) / dur if dur > 0 else 1.0\n    return max(0.0, min(1.0, u))\n"
    )


# ---------------------------------------------------------------- palettes

PALETTES = [
    ("Studio Warm", "#F4EDDF #E8B44C #4E7BA6 #B24C4C #29253B", ["warm", "paper"]),
    ("Studio Cool", "#EDF2F7 #C8D2DC #4E7BA6 #23527C #1B2A3A", ["cool", "corporate"]),
    ("Sunset Fade", "#2B1B3D #7A2E4F #D94F70 #F2A65A #FFD9A0", ["sunset", "warm"]),
    ("Forest Morning", "#F2F0E4 #C9D8B6 #7FB069 #4A7247 #2C3B2D", ["nature", "fresh"]),
    ("Ocean Deep", "#EAF4F8 #BFE3E8 #5ABFC8 #2E6E8E #17384D", ["ocean", "calm"]),
    ("Neon Nights", "#0F0E17 #2A2E45 #8A4FFF #00E5FF #FF4E9B", ["neon", "night"]),
    ("Berry Pop", "#FFF4F6 #FFC2D1 #F26BA8 #A6266D #5C1A3D", ["candy", "bold"]),
    ("Desert Clay", "#F7EBDD #E4C09B #C9784C #8C4A2F #5B3A2A", ["desert", "earthy"]),
    ("Mono Ink", "#FFFFFF #D1D1D1 #8C8C8C #3D3D3D #1A1A1A", ["monochrome", "minimal"]),
    ("Mint Studio", "#F0F7F2 #CDE8DC #7FC8A9 #3E9C77 #2A5D4F", ["fresh", "calm"]),
    ("Retro Diner", "#FFF7E6 #FFD9A0 #F2A65A #D94F70 #7A2E4F", ["retro", "vintage"]),
    ("Cyber Slate", "#F5F7FA #C3CCDA #64748B #334155 #0F172A", ["tech", "corporate"]),
    ("Autumn Harvest", "#FBF3E4 #E8C170 #C05B3C #8A4F3D #4A2C24", ["autumn", "earthy"]),
    ("Royal Violet", "#F5F0FA #D9C4F0 #9A7BA6 #5B3E8C #2C1F4D", ["luxury", "dreamy"]),
    ("Coral Reef", "#FFF0EB #FFCBB8 #FF8A73 #E4584B #A93226", ["tropical", "bold"]),
    ("Paper Press", "#FFFCF4 #EFE6D2 #D9CDB5 #A69880 #55503F", ["paper", "editorial"]),
    ("Arctic Ice", "#FFFFFF #E3EDF5 #AFC4E8 #6B8CAE #2E4A6B", ["winter", "calm"]),
    ("Jungle Fade", "#EEF4E6 #BDD9A5 #6FA85C #3E7A4E #1F3D2B", ["jungle", "nature"]),
    ("Copper Craft", "#F8F4EE #E3CBA5 #B08954 #7A5230 #3D2B1F", ["craft", "earthy"]),
    ("Sakura Drift", "#FFF5F7 #FADCE3 #F2A0B5 #D96A85 #7A3B55", ["spring", "soft"]),
    ("Emerald Arcade", "#0B1A12 #0F3D2E #1F8A5F #49D49D #A8F0C8", ["arcade", "bold"]),
    ("Golden Hour", "#1F1A14 #5C4620 #B08A2E #E8C170 #FFE9B0", ["warm", "cinematic"]),
]


def palette_assets():
    out = []
    for n, colors, tags in PALETTES:
        cs = colors.split()
        code = palette_preview(n, cs)
        out.append(dict(
            kind="palette", name=n, tags=list(tags),
            description=f"Named palette '{n}' with {len(cs)} colors: " + ", ".join(cs),
            code=code, data=dict(colors=cs, count=len(cs)),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out


def palette_preview(name, cs):
    swatches = []
    for i, c in enumerate(cs):
        x = 190 + i * 190
        swatches.append(
            f"    api.rect({x}, 250, 170, 200, '{c}')\n"
            f"    api.text('{c}', {x + 10}, 480, 22, '#29253B', False)"
        )
    body = "\n".join(swatches)
    return f'''# Palette preview card: {name}.
def draw(canvas, t, progress, scene, api):
    api.clear('#FFFCF4')
    api.text("{name}", 640, 130, 46, '#29253B', True, 'center')
    api.text("palette preview", 640, 170, 22, '#8C8C8C', False, 'center')
{body}
    # gentle highlight sweep over the swatches
    for i in range({len(cs)}):
        u = window(progress, 0.05 + i * 0.1, 0.3)
        api.rect(190 + i * 190, 250, 170, 200 * u if u < 1 else 200, '#FFFFFF66') if u < 1 else None

{_ease_block()}'''


# ---------------------------------------------------------------- art styles

STYLES = [
    # name, tags, colors, background, font, motion language, do, dont, motif
    ("Paper Studio", ["paper", "editorial"], "#FFFCF4 #EFE6D2 #D9CDB5 #A69880 #55503F", "#F4EDDF", "Georgia",
     "paper cards settle with damped spring pops; lists stagger in from the left; tape strips pin notes",
     "use soft off-whites and ink browns; rotate papers 1-3 degrees",
     "avoid saturated RGB; avoid straight-on rigid grids", "paper"),
    ("Ink Line", ["minimal", "outline"], "#FFFFFF #F5F5F2 #29253B #8C8C8C #D1C7B7", "#F5F5F2", "Georgia",
     "lines draw in like pen strokes; dots trail the cursor; a single accent in warm brown",
     "use 3px round-cap lines; leave generous margins",
     "avoid fills where a stroke will do; avoid drop shadows", "lines"),
    ("Neon Grid", ["retro", "synth"], "#0F0E17 #2A2E45 #8A4FFF #00E5FF #FF4E9B", "#0F0E17", "Impact",
     "glow pulses at 1.6 Hz; scanline drifts; chrome text rises with a snap",
     "use two neon accents max per frame; deep purple background",
     "avoid white backgrounds; avoid soft pastels", "grid"),
    ("Sunset Fade", ["warm", "gradient"], "#2B1B3D #7A2E4F #D94F70 #F2A65A #FFD9A0", "#2B1B3D", "Georgia",
     "elements cross-dissolve along a vertical gradient; titles bloom from below",
     "layer purple over amber; keep the darkest tone for text",
     "avoid sharp hard edges; avoid pure black", "gradient"),
    ("Forest Flat", ["nature", "flat"], "#EEF4E6 #BDD9A5 #6FA85C #3E7A4E #1F3D2B", "#EEF4E6", "Arial",
     "leaves drift on a sine; cards rise 12 px with ease-out; parallax rows at 3 depths",
     "use three greens plus a light cream background",
     "avoid gradients; avoid heavy strokes", "blobs"),
    ("Ocean Calm", ["calm", "corporate"], "#EAF4F8 #BFE3E8 #5ABFC8 #2E6E8E #17384D", "#EAF4F8", "Arial",
     "waves breathe slowly (4 s period); content fades up 20 px; bubbles rise occasionally",
     "keep 60% background; blue accents in balance",
     "avoid flicker; avoid high-contrast red", "waves"),
    ("Bold Poster", ["poster", "bold"], "#FFFCF4 #F2A65A #B24C4C #29253B #E8B44C", "#F2A65A", "Impact",
     "blocks slam in with overshoot; giant type slides; quick cuts at 0.4 s",
     "use huge margins; rotate accents 90 degrees for energy",
     "avoid subtle shadows; avoid thin strokes", "blocks"),
    ("Mono Ink Print", ["monochrome", "press"], "#FFFFFF #D1D1D1 #8C8C8C #3D3D3D #1A1A1A", "#FFFFFF", "Impact",
     "type stamps in with a 2-frame press; rules slide out from center; halftone dots shimmer",
     "use only grays and ink; one accent allowed",
     "avoid color; avoid soft edges", "halftone"),
    ("Sakura Soft", ["spring", "soft"], "#FFF5F7 #FADCE3 #F2A0B5 #D96A85 #7A3B55", "#FFF5F7", "Georgia",
     "petals flutter down on a 2 Hz sway; cards drift in on a curve; type fades with a blush",
     "use rounded corners 20 px; soft pinks with one deep accent",
     "avoid hard shadows; avoid aggressive motion", "petals"),
    ("Cyber Slate", ["tech", "corporate"], "#F5F7FA #C3CCDA #64748B #334155 #0F172A", "#F5F7FA", "Arial",
     "panels slide with cubic-bezier(0.2,0.8,0.2,1); counters tick up; connecting lines trace nodes",
     "use a light background with slate depth hierarchy",
     "avoid decorative flourish; keep motion 300-500 ms", "nodes"),
    ("Arcade Glow", ["arcade", "playful"], "#0B1A12 #0F3D2E #1F8A5F #49D49D #A8F0C8", "#0B1A12", "Impact",
     "sprites pop in stepped increments (8 fps feel); coins spin; text blips",
     "use stepped motion, not smooth easing; pixel-ish blocks",
     "avoid smooth gradients; avoid serif fonts", "steps"),
    ("Golden Hour", ["cinematic", "warm"], "#1F1A14 #5C4620 #B08A2E #E8C170 #FFE9B0", "#1F1A14", "Georgia",
     "slow push-ins (1.12x); light rays sweep; captions fade in lower third",
     "use dark warm browns; light blooms from the top-right",
     "avoid fast cuts; avoid saturated blue", "rays"),
    ("Candy Pop", ["candy", "youth"], "#FFF4F6 #FFC2D1 #F26BA8 #A6266D #5C1A3D", "#FFF4F6", "Arial",
     "bubble text bounces with squash-and-stretch; confetti bursts; wiggle at 3 Hz",
     "use fat rounded strokes and bright accents",
     "avoid muted earth tones; avoid slow fades", "bubbles"),
    ("Blueprint", ["technical", "draft"], "#F7FAFF #DCE8F5 #4E7BA6 #23527C #14263D", "#F7FAFF", "Arial",
     "construction lines draw edge-to-edge; measurements count up; corner brackets snap",
     "use thin 2px lines, dashed where possible",
     "avoid fills; avoid organic curves", "blueprint"),
    ("Editorial Serif", ["editorial", "elegant"], "#FFFCF4 #EFE6D2 #29253B #8C8C8C #B24C4C", "#FFFCF4", "Georgia",
     "drop caps fade first, body follows; columns stagger 80 ms apart; a red rule underlines",
     "use serif titles with generous leading; red accent used once per scene",
     "avoid all-caps body text; avoid heavy effects", "columns"),
    ("Vapor Drift", ["retro", "dreamy"], "#F5F0FA #D9C4F0 #9A7BA6 #5B3E8C #2C1F4D", "#F5F0FA", "Georgia",
     "elements float up slowly (12 px/s); soft blurs cross-dissolve; stars twinkle 0.7 s period",
     "use lavender depth ladder; glow only on accents",
     "avoid sharp outlines; avoid fast motion", "stars"),
    ("Terracotta Craft", ["craft", "earthy"], "#F8F4EE #E3CBA5 #B08954 #7A5230 #3D2B1F", "#F8F4EE", "Georgia",
     "stamps press with a 1.2x squash; hand-drawn underlines wobble; textures settle like sand",
     "use warm clay tones with cream; irregular edges welcome",
     "avoid perfect geometry; avoid neon", "stamps"),
    ("Nordic Frost", ["minimal", "cool"], "#FFFFFF #E3EDF5 #AFC4E8 #6B8CAE #2E4A6B", "#FFFFFF", "Arial",
     "items slide with linear precision (250 ms); thin rules expand; snow settles occasionally",
     "use airy whitespace; steel blues; hairline strokes",
     "avoid decoration; avoid warm clutter", "frost"),
    ("Jungle Layer", ["jungle", "rich"], "#EEF4E6 #BDD9A5 #6FA85C #3E7A4E #1F3D2B", "#1F3D2B", "Georgia",
     "foreground leaves sway 30% more than background; moths orbit; title pushes through foliage",
     "use layered silhouettes; the darkest green for background",
     "avoid flat single-layer scenes; avoid pastel", "foliage"),
    ("Chalkboard", ["classroom", "hand"], "#2C2C2C #F5F5F0 #E8C170 #8C8C8C #FFFCF4", "#2C2C2C", "Georgia",
     "words write in letter by letter; chalk dust puffs; arrows draw with a wiggle",
     "use white chalk on slate; cream highlights",
     "avoid solid fills; avoid glossy gradients", "chalk"),
    ("Retro Diner", ["retro", "food"], "#FFF7E6 #FFD9A0 #F2A65A #D94F70 #7A2E4F", "#FFF7E6", "Impact",
     "badges spin in; checkerboard floors scroll slowly; straws bob in cups",
     "use cream background; red and mustard accents; rounded badges",
     "avoid muted gray; avoid thin elegant serif", "badges"),
    ("Deep Space", ["space", "cinematic"], "#0B1023 #1D2A4D #4E7BA6 #9FB8E8 #E8C170", "#0B1023", "Arial",
     "slow star parallax; planets rotate at fixed rates; titles drift with a 0.3 scale push",
     "use deep navy with one warm gold accent",
     "avoid busy foregrounds; avoid pure white text", "space"),
    ("Origami Fold", ["paper", "geometric"], "#FFFDF7 #EFE6D2 #D96C4C #7FB069 #4E7BA6", "#FFFDF7", "Arial",
     "shapes fold open along a crease (scale-y from 0.1); shadows rotate with the fold",
     "use flat colored facets on a paper background",
     "avoid gradients; avoid curved shapes", "folds"),
    ("Watercolor Wash", ["soft", "art"], "#FBF8F2 #E8D8E4 #B4A0C4 #7A6C8C #4A3B55", "#FBF8F2", "Georgia",
     "washes bloom outward (scale 0.6 to 1.0 with ease-out); pigments drift 8 px",
     "use muted layered tints; soft edges",
     "avoid hard outlines; avoid pure saturated color", "washes"),
    ("Spotlight Stage", ["dramatic", "dark"], "#141414 #F2E7C4 #E8B44C #B24C4C #29253B", "#141414", "Georgia",
     "spotlight cones sweep; steps rise into the light; text pops with a single flash",
     "use near-black background with warm spotlight tans",
     "avoid even lighting; avoid cool blues", "spot"),
    ("Isometric Blocks", ["3d", "technical"], "#F2F7FA #C3CCDA #4E7BA6 #B24C4C #E8B44C", "#F2F7FA", "Arial",
     "blocks rise from the grid with a 0.2 lift and settle; labels fade in after the block lands",
     "use 30-degree isometric facets; soft ground shadows",
     "avoid perspective curves; avoid organic shapes", "iso"),
    ("Neue Swiss", ["swiss", "grid"], "#FFFFFF #F2F2F0 #1A1A1A #D94F70 #4E7BA6", "#FFFFFF", "Arial",
     "elements snap on a strict 8 px grid with 0 easing; a red dot marks focus",
     "use huge Helvetica-like type; one accent color",
     "avoid decoration; avoid rotation", "gridlines"),
    ("Comic Panel", ["comic", "bold"], "#FFFBEF #F5F2E8 #29253B #F2A65A #D94F70", "#FFFBEF", "Impact",
     "panels slam in with 2-frame white flashes; speech bubbles pop with a tail wiggle",
     "use heavy 6px outlines; ben-day dot shading",
     "avoid subtle gradients; avoid thin type", "panels"),
    ("Lavender Fields", ["calm", "soft"], "#F5F0FA #E3D0EE #9A7BA6 #5B3E8C #2C1F4D", "#F5F0FA", "Georgia",
     "rows sway in phase offset; the camera drifts 5%; petals stream at 6 px/s",
     "use purple-on-lavender pairs; soft morning light",
     "avoid hard contrast; avoid fast motion", "fields"),
    ("Copper Circuit", ["tech", "warm"], "#1F1A14 #5C4620 #B08A2E #E8C170 #FFFCF4", "#1F1A14", "Arial",
     "traces light up sequentially (100 ms steps); pulses travel along paths; nodes blink on arrival",
     "use copper on dark bronze; small precise type",
     "avoid pastel; avoid organic wobble", "circuit"),
    ("Bubblegum Grid", ["candy", "grid"], "#FFF0F5 #FFD1E3 #FF9EC4 #E4584B #7A2E4F", "#FFF0F5", "Impact",
     "tiles pop in a checker stagger; hearts float up 30 px and fade; borders pulse once",
     "use pink ladder with one deep accent; rounded 16 px tiles",
     "avoid dark themes; avoid thin lines", "candygrid"),
    ("Emerald Dusk", ["nature", "night"], "#0F2318 #1F4A33 #2FA37A #7FD1A8 #E3F5EB", "#0F2318", "Georgia",
     "fireflies orbit on lissajous paths; grass silhouettes sway 2 Hz; moonlight fade",
     "use deep green night with mint accents",
     "avoid daylight saturation; avoid pure black", "fireflies"),
    ("Rust Motion", ["industrial", "earthy"], "#F2EDE4 #D9C6B0 #B08954 #7A5230 #3D2B1F", "#F2EDE4", "Impact",
     "plates slide with mechanical 150 ms steps; rivets appear on landing; gauge needles swing",
     "use rust browns with steel cream; stencil type",
     "avoid soft organic curves; avoid gloss", "plates"),
    ("Aurora Wave", ["dreamy", "night"], "#0B1023 #2A2E45 #4E7BA6 #7FC8DC #A8F0C8", "#0B1023", "Arial",
     "ribbons ripple with two-octave sine stacks; stars slowly rotate; type fades through the ribbon",
     "use teal-to-mint gradient bands on deep navy",
     "avoid hard shapes; avoid warm reds", "aurora"),
    ("Claymation", ["playful", "hand"], "#F7EFE6 #E3C9A5 #D96C4C #B08954 #5C4620", "#F7EFE6", "Georgia",
     "steps squash 1.15x before settling; heads tilt 4 degrees; fingerprints in the texture",
     "use matte clay tones; rounded everything",
     "avoid gloss; avoid sharp corners", "clay"),
    ("News Ticker", ["broadcast", "corporate"], "#F5F7FA #E3EDF5 #64748B #B24C4C #1A1A1A", "#F5F7FA", "Arial",
     "lower third slides right-to-left at 90 px/s; straps snap in; a red 'live' dot pulses",
     "use clean strap bars; two type sizes max",
     "avoid decorative fonts; avoid busy backgrounds", "ticker"),
    ("Cotton Candy", ["youth", "soft"], "#FFF5FA #FADCF0 #C9A6E8 #7FC8DC #B24C4C", "#FFF5FA", "Arial",
     "clouds bounce at 1.2 Hz with a 5% squash; sprinkles fall with rotation",
     "use pastel pink/blue mix; one saturated accent",
     "avoid dark colors; avoid sharp geometry", "clouds"),
    ("Steel Mono", ["corporate", "minimal"], "#FFFFFF #E8E8E6 #6B6B6B #3A3A3A #4E7BA6", "#FFFFFF", "Arial",
     "bars grow with ease-in-out; labels fade after bars settle; a blue marker sweeps",
     "use gray ladder with one blue accent; left-aligned data",
     "avoid ornament; avoid color variety", "bars"),
    ("Lantern Night", ["festival", "warm"], "#1F1A14 #3D2B1F #B08A2E #E8C170 #FFE9B0", "#1F1A14", "Georgia",
     "lanterns rise slowly with a bob; glow pulses 0.8 s; warm text fades in below",
     "use warm golds on deep brown; rounded lantern shapes",
     "avoid cool blues; avoid fast cuts", "lanterns"),
    ("Mint Broadcast", ["clean", "broadcast"], "#F0F7F2 #CDE8DC #7FC8A9 #2A5D4F #17251F", "#F0F7F2", "Arial",
     "straps slide with a soft overshoot; counters roll up; a mint tick marks each item",
     "use mint-on-cream layers; keep 60% background",
     "avoid heavy shadows; avoid saturated red", "mint"),
]


def style_preview(name, colors, bg, motif):
    c = colors.split()
    motif_lines = ""
    if motif == "paper":
        motif_lines = (
            f"    api.paper(140, 180, 460, 330, '{c[0]}', -2)\n"
            f"    api.box(620, 200, 200, 60, '{c[2]}', 12)\n"
            f"    api.circle(880, 330, 70, '{c[3]}')"
        )
    elif motif == "lines":
        motif_lines = "\n".join(
            f"    api.line({120 + i * 160}, 160, {160 + i * 160}, 560, '{c[2]}', 3)" for i in range(7)
        )
    elif motif == "grid":
        motif_lines = "\n".join(
            [f"    api.line({140 + i * 160}, 160, {140 + i * 160}, 560, '{c[1]}', 2)" for i in range(7)]
            + [f"    api.line(140, {200 + j * 90}, 1100, {200 + j * 90}, '{c[1]}', 2)" for j in range(5)]
        )
    elif motif == "gradient":
        motif_lines = f"    api.box(160, 180, 960, 380, '{c[0]}', 24, fill2='{c[2]}')"
    elif motif == "blobs":
        motif_lines = "\n".join(
            f"    api.circle({240 + i * 180}, {300 + (i % 2) * 120}, {60 + i * 6}, '{c[i % 5]}')" for i in range(5)
        )
    elif motif == "waves":
        pts = ", ".join(f"({140 + i * 60}, {380 + 36 * math.sin(i * 0.8)})" for i in range(17))
        motif_lines = f"    api.polygon([{pts}], '{c[2]}')"
    elif motif == "blocks":
        motif_lines = "\n".join(
            f"    api.rect({160 + i * 170}, {200 + (i % 3) * 90}, 150, 70, '{c[i % 5]}')" for i in range(6)
        )
    elif motif == "halftone":
        motif_lines = "\n".join(
            f"    api.circle({180 + (i % 10) * 100}, {220 + (i // 10) * 60}, {2 + (i % 3)}, '{c[2]}')"
            for i in range(30)
        )
    elif motif == "petals":
        motif_lines = "\n".join(
            f"    api.polygon([{390 + i * 110}, 340, {410 + i * 110}, 280, {430 + i * 110}, 340], '{c[i % 5]}')"
            for i in range(5)
        )
    elif motif == "nodes":
        motif_lines = "\n".join(
            [f"    api.circle({260 + i * 160}, {280 + (i % 2) * 160}, 18, '{c[3]}')" for i in range(5)]
            + [f"    api.line({260 + i * 160}, {280 + (i % 2) * 160}, {420 + i * 160}, {280 + ((i + 1) % 2) * 160}, '{c[2]}', 2)" for i in range(4)]
        )
    elif motif == "stars":
        motif_lines = "\n".join(
            f"    api.circle({180 + i * 130}, {200 + (i * 67) % 300}, {2 + i % 3}, '{c[2]}')" for i in range(8)
        )
    elif motif == "chalk":
        motif_lines = "\n".join(
            f"    api.line({200 + i * 40}, {420 + 8 * math.sin(i)}, {236 + i * 40}, {420 - 6 * math.cos(i)}, '{c[1]}', 4)"
            for i in range(20)
        )
    else:
        motif_lines = "\n".join(
            f"    api.circle({220 + i * 170}, 360, {44 + i * 4}, '{c[i % 5]}')" for i in range(6)
        )
    swatches = "\n".join(
        f"    api.rect({180 + i * 180}, 590, 160, 50, '{c[i]}')" for i in range(len(c))
    )
    return f'''# Art-style preview card: {name}.
def draw(canvas, t, progress, scene, api):
    api.clear('{bg}')
    api.text("{name}", 640, 120, 48, '{c[3] if bg < "#888888" else c[0]}', True, 'center')
{motif_lines}
{swatches}
    api.text("palette / typography / motion language", 640, 672, 20, '{c[2]}', False, 'center')

{_ease_block()}'''


def style_assets():
    out = []
    for (name, tags, colors, bg, font, motion, do, dont, motif) in STYLES:
        cs = colors.split()
        out.append(dict(
            kind="style", name=name, tags=list(tags),
            description=(
                f"Art style '{name}'. Palette: {', '.join(cs)}. Typography: {font} family. "
                f"Motion language: {motion}. Do: {do}. Don't: {dont}."
            ),
            code=style_preview(name, colors, bg, motif),
            data=dict(background=bg, colors=cs, font=font, guidance=f"Do: {do} Don't: {dont}",
                      motion_language=motion),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out


# ---------------------------------------------------------------- effects (20)

EFFECTS = [
    ("Particle Drift", ["ambient"], "40 motes drift and shimmer across the frame",
     "for i in range(40):\n        x = (i * 137.5 + t * 26 * (0.5 + (i % 5) / 8)) % 1280\n        y = ((i * 79.3) % 720 + t * 16) % 720\n        api.circle(x, y, 2 + (i % 3), '#F5E7C6')"),
    ("Sparkle Field", ["glitter"], "cross-fading sparkles twinkle in place",
     "for i in range(36):\n        a = 0.25 + 0.75 * abs(math.sin(t * 2 + i * 0.7))\n        x = 90 + (i % 9) * 140\n        y = 150 + (i // 9) * 120\n        api.circle(x, y, 2 + 3 * a, '#FFE9B0')"),
    ("Confetti Burst", ["party"], "confetti pieces tumble with rotation",
     "for i in range(50):\n        x = 640 + (i * 37 % 620) * math.cos(t * 1.2 + i)\n        y = ((i * 53 + t * 220) % 900) - 90\n        api.box(x, y, 10, 6, ['#D94F70', '#E8B44C', '#4E7BA6', '#7FB069'][i % 4], 2)"),
    ("Snowfall", ["weather"], "slow snow settles with sway",
     "for i in range(48):\n        x = (i * 131 + 40 * math.sin(t + i)) % 1280\n        y = ((i * 97 + t * 42) % 820) - 50\n        api.circle(x, y, 2 + (i % 3), '#FFFFFF')"),
    ("Rain Streaks", ["weather"], "diagonal rain streaks rush down",
     "for i in range(40):\n        x = (i * 149 - t * 60) % 1280\n        y = ((i * 61 + t * 480) % 780) - 30\n        api.line(x, y, x - 8, y + 36, '#AFC4E8', 2)"),
    ("Bokeh Glow", ["light"], "soft large circles of light float and breathe",
     "for i in range(14):\n        x = 90 + (i * 173) % 1150\n        y = 120 + (i * 97 + t * 10) % 520\n        r = 26 + 20 * math.sin(t + i)\n        api.circle(x, y, r, '#E8C17066')"),
    ("Light Rays", ["cinematic"], "god rays sweep from the top-right corner",
     "for i in range(6):\n        x = 1280 - i * 90\n        api.polygon([(1280, 0), (1280, 160), (x - 120 + 30 * math.sin(t + i), 720), (x - 260 + 30 * math.sin(t + i), 720)], '#FFE9B022')"),
    ("Vignette Frame", ["cinematic"], "dark soft corners frame the action",
     "for i in range(8):\n        api.rect(0, 0, 1280, 8 + i * 10, '#29253B11')\n        api.rect(0, 712 - 8 - i * 10, 1280, 8 + i * 10, '#29253B11')\n        api.rect(0, 0, 8 + i * 10, 720, '#29253B11')\n        api.rect(1272 - 8 - i * 10, 0, 8 + i * 10, 720, '#29253B11')"),
    ("Film Grain", ["texture"], "fine grain shimmer across the frame",
     "for i in range(120):\n        x = (i * 331 + t * 40) % 1280\n        y = (i * 197) % 720\n        api.circle(x, y, 1, '#29253B55')"),
    ("Scanlines", ["retro"], "horizontal CRT scanlines drift",
     "for i in range(24):\n        y = (i * 30 + (t * 12) % 30) % 720\n        api.rect(0, y, 1280, 4, '#0F0E1755')"),
    ("Speed Lines", ["action"], "manga-style speed lines streak outward",
     "for i in range(22):\n        a = i * 0.286 + 0.2 * math.sin(t * 3 + i)\n        x1 = 640 + math.cos(a) * 300\n        y1 = 360 + math.sin(a) * 260\n        api.line(x1, y1, 640 + math.cos(a) * 900, 360 + math.sin(a) * 800, '#29253B22', 5)"),
    ("Bottom Sweep", ["broadcast"], "a light bar sweeps across the bottom edge",
     "x = (t * 240) % 1480 - 100\n    api.box(x, 660, 180, 14, '#E8B44C99', 7)\n    api.box((x + 640) % 1480 - 100, 660, 120, 10, '#4E7BA699', 5)"),
    ("Color Grade Bars", ["editorial"], "three tinted bars step across the frame",
     "for i in range(3):\n        x = (i * 460 + t * 40) % 1400 - 100\n        api.rect(x, 0, 150, 720, ['#4E7BA622', '#B24C4C22', '#E8B44C22'][i])"),
    ("Bubbles Rise", ["playful"], "translucent bubbles rise and wobble",
     "for i in range(16):\n        x = 120 + (i * 151) % 1040 + 14 * math.sin(t * 2 + i)\n        y = 760 - ((t * 60 + i * 90) % 900)\n        api.circle(x, y, 10 + (i % 4) * 6, '#AFC4E833', stroke='#AFC4E8AA', stroke_width=2)"),
    ("Dust Motes", ["ambient"], "warm dust floats in a light column",
     "for i in range(30):\n        x = 500 + 300 * math.sin(t * 0.4 + i) + (i % 7) * 12\n        y = ((i * 83 + t * 12) % 720)\n        api.circle(x, y, 1 + (i % 2), '#FFE9B033')"),
    ("Focus Ring", ["emphasis"], "an animated ring highlights the center",
     "r = 140 + 26 * math.sin(t * 2)\n    api.circle(640, 360, r, '', stroke='#E8B44CCC', stroke_width=6)\n    api.circle(640, 360, r - 14, '', stroke='#E8B44C66', stroke_width=2)"),
    ("Flash Pulse", ["emphasis"], "a white flash decays after each beat",
     "beat = (t % 2)\n    if beat < 0.5:\n        f = (1 - beat * 2)\n        api.rect(0, 0, 1280, 720, '#FFFFFF' if False else '#FFFFFFAA') if f > 0.3 else None"),
    ("Outline Trace", ["emphasis"], "corner brackets trace around the frame",
     "m = 60\n    for i in range(4):\n        cx = m if i % 2 == 0 else 1280 - m\n        cy = m if i < 2 else 720 - m\n        dx = 1 if i % 2 == 0 else -1\n        dy = 1 if i < 2 else -1\n        api.line(cx, cy, cx + dx * 46, cy, '#4E7BA6', 4)\n        api.line(cx, cy, cx, cy + dy * 46, '#4E7BA6', 4)"),
    ("Warm Tint", ["grade"], "a soft warm color grade wash",
     "api.rect(0, 0, 1280, 720, '#E8B44C1C')\n    api.rect(0, 520, 1280, 200, '#B24C4C14')"),
    ("Night Chill", ["grade"], "a cool night color grade wash",
     "api.rect(0, 0, 1280, 720, '#1D2A4D2E')\n    api.circle(1120, 130, 70, '#F5F0FA22')"),
]


def _indent(body, spaces=4):
    """Normalize a body to function level: the first statement is flush and
    later lines carry +4 extra indentation from the tuple-literal source."""
    out = []
    first = True
    for line in body.split("\n"):
        if not line.strip():
            out.append("")
            continue
        used = len(line) - len(line.lstrip(" "))
        shift = 0 if first else min(4, used)
        first = False
        out.append(" " * spaces + line[shift:])
    return "\n".join(out)


def effect_assets():
    out = []
    for i, (name, tags, desc, body) in enumerate(EFFECTS, 1):
        code = f"""# Effect: {name} — {desc}.
def draw(canvas, t, progress, scene, api):
{_indent(body)}
"""
        out.append(dict(
            kind="effect", name=name, tags=list(tags), description=f"Code effect: {desc}.",
            code=code, data=dict(kind="overlay", intensity=1.0),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out


# ---------------------------------------------------------------- animations (20)

ANIMATIONS = [
    ("Rise In", ["enter"], "rises 120px with ease-out and fades in", """def animate(t, progress, scene):
    u = ease_out(min(1.0, progress * 3))
    return {"x": 0, "y": (1 - u) * 120, "rotation": 0, "scale": 1.0, "opacity": min(1.0, progress * 4)}"""),
    ("Fade In", ["enter"], "simple opacity ramp", """def animate(t, progress, scene):
    u = min(1.0, progress * 2)
    return {"x": 0, "y": 0, "rotation": 0, "scale": 1.0, "opacity": u}"""),
    ("Zoom Pop", ["enter"], "spring-scale entrance with settle", """def animate(t, progress, scene):
    u = min(1.0, progress * 4)
    pop = spring_pop(u)
    return {"x": 0, "y": 0, "rotation": 0, "scale": 0.6 + 0.5 * (1 - abs(pop)) * u, "opacity": min(1.0, u * 2)}"""),
    ("Slide Left In", ["enter"], "enters from the right moving left", """def animate(t, progress, scene):
    u = ease_out(min(1.0, progress * 3))
    return {"x": (1 - u) * 300, "y": 0, "rotation": 0, "scale": 1.0, "opacity": min(1.0, progress * 4)}"""),
    ("Slide Right In", ["enter"], "enters from the left moving right", """def animate(t, progress, scene):
    u = ease_out(min(1.0, progress * 3))
    return {"x": (1 - u) * -300, "y": 0, "rotation": 0, "scale": 1.0, "opacity": min(1.0, progress * 4)}"""),
    ("Bounce In", ["enter"], "drops from above with two bounces", """def animate(t, progress, scene):
    u = min(1.0, progress * 4)
    if u < 0.6:
        y = (1 - ease_out(u / 0.6)) * -260
    else:
        v = (u - 0.6) / 0.4
        y = -abs(math.sin(v * math.pi * 2)) * 60 * (1 - v)
    return {"x": 0, "y": y, "rotation": 0, "scale": 1.0, "opacity": min(1.0, progress * 6)}"""),
    ("Spin In", ["enter"], "rotates in with a decaying wobble", """def animate(t, progress, scene):
    u = min(1.0, progress * 3)
    return {"x": 0, "y": 0, "rotation": (1 - u) * 540 + spring_pop(u) * 18, "scale": 0.4 + 0.6 * u, "opacity": min(1.0, progress * 4)}"""),
    ("Drift Float", ["loop"], "endless gentle float with sway", """def animate(t, progress, scene):
    return {"x": 14 * math.sin(t * 1.2), "y": 10 * math.sin(t * 0.8 + 1.5), "rotation": 2 * math.sin(t), "scale": 1.0, "opacity": 1.0}"""),
    ("Idle Breathe", ["loop"], "subtle breathing scale and lift", """def animate(t, progress, scene):
    b = math.sin(t * 1.5)
    return {"x": 0, "y": -3 * b, "rotation": 0, "scale": 1.0 + 0.02 * b, "opacity": 1.0}"""),
    ("Wiggle", ["loop"], "quick playful wiggle", """def animate(t, progress, scene):
    return {"x": 4 * math.sin(t * 9), "y": 2 * math.sin(t * 7), "rotation": 3 * math.sin(t * 8), "scale": 1.0, "opacity": 1.0}"""),
    ("Pulse", ["loop"], "heart-beat scale pulse", """def animate(t, progress, scene):
    b = (t % 1.2)
    p = math.exp(-8 * abs(b - 0.2)) + 0.6 * math.exp(-8 * abs(b - 0.45))
    return {"x": 0, "y": 0, "rotation": 0, "scale": 1.0 + 0.08 * p, "opacity": 1.0}"""),
    ("Sway", ["loop"], "slow pendulum sway", """def animate(t, progress, scene):
    return {"x": 18 * math.sin(t * 0.7), "y": 0, "rotation": 4 * math.sin(t * 0.7 + 0.4), "scale": 1.0, "opacity": 1.0}"""),
    ("Orbit", ["loop"], "circular orbit motion", """def animate(t, progress, scene):
    a = t * 1.1
    return {"x": 40 * math.cos(a), "y": 26 * math.sin(a), "rotation": 0, "scale": 1.0, "opacity": 1.0}"""),
    ("Talk Swing", ["dialogue"], "head/body swing for talking", """def animate(t, progress, scene):
    u = 0.5 + 0.5 * math.sin(t * 6)
    return {"x": 2 * math.sin(t * 3), "y": 0, "rotation": 2.4 * u - 1.2, "scale": 1.0, "opacity": 1.0}"""),
    ("Gesture Nod", ["dialogue"], "nod and present toward the right", """def animate(t, progress, scene):
    n = 6 * math.sin(t * 2.4)
    return {"x": 6 + 3 * math.sin(t * 2.4), "y": n * 0.6, "rotation": n, "scale": 1.0, "opacity": 1.0}"""),
    ("Camera Push", ["camera"], "camera push-in feel via scale", """def animate(t, progress, scene):
    u = ease_in_out(min(1.0, progress))
    return {"x": 0, "y": 0, "rotation": 0, "scale": 1.0 + 0.14 * u, "opacity": 1.0}"""),
    ("Camera Pan", ["camera"], "camera pan feel via offset", """def animate(t, progress, scene):
    u = ease_in_out(min(1.0, progress))
    return {"x": -46 * u, "y": 6 * u, "rotation": -1.2 * u, "scale": 1.02, "opacity": 1.0}"""),
    ("Shake", ["impact"], "impact shake with decay", """def animate(t, progress, scene):
    d = math.exp(-4 * progress)
    return {"x": 10 * math.sin(t * 34) * d, "y": 8 * math.sin(t * 27) * d, "rotation": 1.6 * math.sin(t * 30) * d, "scale": 1.0, "opacity": 1.0}"""),
    ("Exit Tuck", ["exit"], "tucks up and away to the right", """def animate(t, progress, scene):
    u = ease_in_out(window(progress, 0.75, 0.25))
    return {"x": 300 * u, "y": -70 * u, "rotation": -6 * u, "scale": 1.0 - 0.3 * u, "opacity": 1.0 - 0.9 * u}"""),
    ("Exit Fade Drop", ["exit"], "fades while dropping slightly", """def animate(t, progress, scene):
    u = window(progress, 0.8, 0.2)
    return {"x": 0, "y": 40 * u, "rotation": 2 * u, "scale": 1.0, "opacity": 1.0 - u}"""),
]


def animation_assets():
    out = []
    for name, tags, desc, code in ANIMATIONS:
        full = code + "\n\ndef ease_out(t):\n    return 1.0 - (1.0 - t) ** 3\n\ndef ease_in_out(t):\n    return t * t * (3.0 - 2.0 * t)\n\ndef window(p, start, dur):\n    u = (p - start) / dur if dur > 0 else 1.0\n    return max(0.0, min(1.0, u))\n\ndef spring_pop(t):\n    return math.exp(-3.0 * t) * math.cos(9.0 * t)\n"
        out.append(dict(
            kind="animation", name=name, tags=list(tags), description=f"Motion preset: {desc}.",
            code=full,
            data=dict(action="Keyframes", duration=2.0, delay=0, easing="ease-out", intensity=1.0, loop=tags and "loop" in tags,
                      frames=[dict(time=0.0, x=0, y=0, scale=1, rotation=0, opacity=1)]),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out




# ---------------------------------------------------------------- sounds (procedural + prompts)

SOUNDS = [
    ("Calm Pad Bed", ["music", "ambient"], "soft ambient pad, slow chord changes",
     "chords = [[220.0, 277.18, 329.63], [196.0, 246.94, 293.66], [174.61, 220.0, 261.63], [196.0, 246.94, 311.13]]\n    for bar in range(8):\n        for hz in chords[bar % 4]:\n            api.note(bar * 3, 2.9, hz, 0.12)\n        api.note(bar * 3, 0.5, 55, 0.06)"),
    ("Uplifting Arp", ["music", "upbeat"], "bright arpeggio loop, major key",
     "notes = [261.63, 329.63, 392.0, 523.25, 659.25, 523.25, 392.0, 329.63]\n    for bar in range(8):\n        for n, hz in enumerate(notes):\n            api.note(bar * 3 + n * 0.375, 0.34, hz, 0.15)\n    for bar in range(8):\n        api.note(bar * 3, 1.4, 130.81, 0.1)"),
    ("Tense Pulse", ["music", "tense"], "minor drone with a ticking pulse",
     "for bar in range(12):\n        api.note(bar * 2, 1.9, 110.0, 0.12)\n        api.note(bar * 2, 1.9, 116.54, 0.08)\n        for tick in range(4):\n            api.note(bar * 2 + tick * 0.5, 0.06, 880, 0.05)"),
    ("Dreamy Wash", ["music", "dreamy"], "whole-tone shimmer drifting",
     "notes = [293.66, 329.63, 369.99, 415.3, 466.16]\n    for bar in range(6):\n        for n, hz in enumerate(notes):\n            if n % 2 == 0:\n                api.note(bar * 4 + n * 0.8, 3.0, hz, 0.09)\n            else:\n                api.note(bar * 4 + n * 0.8, 1.2, hz, 0.06)"),
    ("Cozy Pluck", ["music", "cozy"], "warm plucked lullaby pattern",
     "notes = [220.0, 261.63, 329.63, 261.63, 220.0, 174.61]\n    for bar in range(8):\n        for n, hz in enumerate(notes):\n            api.note(bar * 3 + n * 0.5, 0.42, hz, 0.13)"),
    ("Mystery Loop", ["music", "mystery"], "detuned minor motif with space",
     "for bar in range(6):\n        api.note(bar * 4, 3.6, 146.83, 0.1)\n        api.note(bar * 4, 3.6, 155.56, 0.07)\n        api.note(bar * 4 + 1.5, 1.2, 587.33, 0.05)\n        api.note(bar * 4 + 2.5, 1.0, 440.0, 0.05)"),
    ("Epic Build", ["music", "epic"], "rising fifth-stacks with a timpani pulse",
     "for bar in range(8):\n        power = 0.08 + bar * 0.02\n        api.note(bar * 3, 2.8, 130.81, power)\n        api.note(bar * 3, 2.8, 196.0, power * 0.8)\n        if bar > 3:\n            api.note(bar * 3 + 1.5, 0.5, 65.41, 0.16)\n        api.note(bar * 3 + 2, 0.4, 523.25, 0.05 * (bar + 1) / 4)"),
    ("Funky Strut", ["music", "funky"], "syncopated bass with offbeat stabs",
     "for bar in range(8):\n        api.note(bar * 2, 0.4, 98.0, 0.16)\n        api.note(bar * 2 + 0.75, 0.3, 98.0, 0.12)\n        api.note(bar * 2 + 1.0, 0.2, 392.0, 0.09)\n        api.note(bar * 2 + 1.5, 0.2, 466.16, 0.09)\n        api.note(bar * 2 + 1.75, 0.25, 116.48, 0.12)"),
    ("Whoosh", ["sfx", "transition"], "fast rising air sweep",
     "for n in range(30):\n        hz = 120 + n * 40\n        api.note(n * 0.02, 0.5, hz, 0.04)"),
    ("Pop", ["sfx", "ui"], "short percussive pop",
     "api.note(0, 0.12, 440, 0.2)\n    api.note(0.02, 0.1, 660, 0.12)\n    api.note(0.12, 0.06, 880, 0.08)"),
    ("Ding", ["sfx", "ui"], "clean service bell ding",
     "api.note(0, 1.4, 1318.5, 0.14)\n    api.note(0, 1.4, 1318.5 * 2.76, 0.03)\n    api.note(0.001, 1.0, 1318.5 * 1.5, 0.02)"),
    ("Success Chime", ["sfx", "ui"], "three-note ascending confirmation",
     "api.note(0, 0.25, 523.25, 0.12)\n    api.note(0.16, 0.25, 659.25, 0.12)\n    api.note(0.32, 0.6, 783.99, 0.14)"),
    ("Error Buzz", ["sfx", "ui"], "low double buzz",
     "api.note(0, 0.16, 146.83, 0.16)\n    api.note(0.22, 0.16, 146.83, 0.16)\n    api.note(0, 0.4, 73.42, 0.08)"),
    ("Sparkle Sweep", ["sfx", "magic"], "glittering rising sparkle",
     "for n in range(16):\n        api.note(n * 0.05, 0.3, 880 * (1 + n * 0.18), 0.05)"),
    ("Drum Roll", ["sfx", "impact"], "building snare-style roll",
     "for n in range(24):\n        api.note(n * 0.08, 0.07, 196 + (n % 2) * 8, 0.1 + n * 0.004)\n    api.note(1.95, 0.8, 98, 0.2)"),
    ("Heartbeat", ["sfx", "drama"], "dual thump loop",
     "for beat in range(8):\n        api.note(beat * 1.0, 0.14, 49, 0.2)\n        api.note(beat * 1.0 + 0.22, 0.12, 42, 0.14)"),
    ("Clock Tick", ["sfx", "ambient"], "dry tick every second",
     "for tick in range(12):\n        api.note(tick * 1.0, 0.03, 1200, 0.07)\n        api.note(tick * 1.0 + 0.5, 0.03, 1000, 0.05)"),
    ("Bubble", ["sfx", "playful"], "bubbly water pops",
     "for n in range(6):\n        api.note(n * 0.22, 0.16, 180 + n * 60, 0.14)\n    api.note(1.4, 0.2, 120, 0.1)"),
    ("Rise Reveal", ["sfx", "transition"], "tension riser into a cut",
     "for n in range(20):\n        api.note(n * 0.08, 0.3, 160 + n * 30, 0.05)\n    api.note(1.6, 0.9, 80, 0.18)"),
]

# For sounds the code IS procedural; for richer audio the prompt is an
# external-generation prompt (REQ: ship detailed per-sound generation prompts).
EXTERNAL_AUDIO_PROMPT = (
    "Produce a studio-quality {duration}s audio file matching this description: '{desc}'. "
    "SFX category: {tags}. Keep it loopable, peak-normalized to -1 dB, WAV or MP3. "
    "No copyrighted material."
)


def sound_assets():
    out = []
    for name, tags, desc, body in SOUNDS:
        code = f'''# Sound: {name} — {desc} (procedural, synthesized in-app via note()).
def score(cue, api):
{_indent(body)}
'''
        prompt = EXTERNAL_AUDIO_PROMPT.format(duration=12, desc=desc, tags=", ".join(tags))
        out.append(dict(
            kind="sound", name=name, tags=list(tags), description=f"Procedural sound: {desc}.",
            code=code, data=dict(kind="music" if "music" in tags else "sound", duration=12, loop=True,
                                 external_prompt=prompt),
            origin="builtin", source="MotionStudio built-in starter library",
            extra_prompt=prompt,
        ))
    return out


# ---------------------------------------------------------------- scene templates, snippets, dialogue

SCENE_TEMPLATES = [
    ("Title Card Scene", ["title"], """def draw(canvas, t, progress, scene, api):
    # Title card: backdrop, tape strip, headline rises, underline draws.
    api.clear('#F4EDDF')
    api.paper(240, 170, 800, 380, '#FFFCF4', -1)
    api.box(560, 150, 160, 44, '#E8B44C', 10)
    u = ease_out(window(progress, 0.05, 0.35))
    api.text(scene['name'], 640, 340, 56, '#29253B', True, 'center')
    w = 520 * u
    api.rect(640 - w / 2, 380, w if w > 1 else 1, 8, '#B24C4C')
    for n in range(3):
        uu = window(progress, 0.4 + n * 0.12, 0.3)
        api.circle(560 + n * 80, 460 - 60 * uu, 14, '#4E7BA6')
""",
     dict(background="#F4EDDF", duration=4, camera="Still", transition="Fade")),
    ("Lower Third Scene", ["broadcast"], """def draw(canvas, t, progress, scene, api):
    # Lower third strap: slides in left, text reveals right, small live dot pulses.
    api.clear('#EAF4F8')
    u = ease_out(window(progress, 0.1, 0.3))
    x = -400 + 400 * u
    api.box(x, 520, 700, 90, '#17384D', 14)
    api.box(x + 700, 535, 300 * u if u > 0.05 else 1, 60, '#B24C4C', 10)
    if u > 0.6:
        api.text(scene['name'], x + 40, 575, 34, '#FFFCF4', True)
    r = 6 + 2 * math.sin(t * 6)
    api.circle(x + 670, 565, r, '#D94F70')
""",
     dict(background="#EAF4F8", duration=5, camera="Still", transition="Cut")),
    ("End Card Scene", ["outro"], """def draw(canvas, t, progress, scene, api):
    # End card: logo zooms gently, thanks line fades, confetti celebrate.
    api.clear('#29253B')
    z = 1 + 0.06 * progress
    api.save(); api.scale(z, z)
    api.circle(640, 300, 90 * z / z, '#E8B44C')
    api.text('MotionStudio', 640, 470, 44, '#FFFCF4', True, 'center')
    api.restore()
    f = window(progress, 0.3, 0.2)
    api.text('thanks for watching', 640, 545, 26, '#D9CDB5', False, 'center')
    if f > 0.1:
        for i in range(18):
            x = (i * 71 + t * 60) % 1280
            y = (i * 53 + t * 130) % 720
            api.box(x, y, 8, 6, ['#D94F70', '#E8B44C', '#4E7BA6'][i % 3], 2)
""",
     dict(background="#29253B", duration=4, camera="Push in", transition="Fade")),
    ("Split Layout Scene", ["explainer"], """def draw(canvas, t, progress, scene, api):
    # Split layout: left panel content list staggers in, right visual bobs.
    api.clear('#FFFCF4')
    api.rect(0, 0, 560, 720, '#F2E7C4')
    api.text(scene['name'], 70, 120, 40, '#29253B', True)
    for n in range(4):
        u = ease_out(window(progress, 0.08 + n * 0.1, 0.3))
        api.box(70, 190 + n * 110, 420 * u if u > 0.05 else 1, 74, '#FFFCF4', 12, stroke='#D9CDB5', stroke_width=2)
    bob = 12 * math.sin(t * 2)
    api.circle(940, 330 + bob, 110, '#4E7BA6', fill2='#DDE7F2', stroke='#29253B', stroke_width=4)
""",
     dict(background="#FFFCF4", duration=6, camera="Still", transition="Wipe")),
]


def scene_assets():
    out = []
    for name, tags, code, data in SCENE_TEMPLATES:
        out.append(dict(
            kind="scene", name=name, tags=list(tags),
            description=f"Scene template: {name}. Duration {data.get('duration')}s, camera {data.get('camera')}.",
            code=code + "\n" + _ease_block(),
            data=data, origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out


SNIPPETS = [
    ("Paper Card Component", ["layout"], '''def draw_paper_card(api, x, y, w, h, color="#FFFCF4", angle=-1):
    # Reusable rotated paper sheet with a soft shadow.
    api.save()
    api.translate(x + w / 2, y + h / 2)
    api.rotate(angle)
    api.translate(-(x + w / 2), -(y + h / 2))
    api.paper(x, y, w, h, color, 0)
    api.restore()
'''),
    ("Tape Strip Component", ["layout"], '''def draw_tape(api, x, y, w=90, h=26, angle=-4):
    # Masking-tape strip pins notes to surfaces.
    api.save()
    api.translate(x, y)
    api.rotate(angle)
    api.box(-w / 2, -h / 2, w, h, "#EFE6D2", 4, stroke="#D9CDB5", stroke_width=2)
    api.restore()
'''),
    ("Pill Label Component", ["typography"], '''def draw_pill(api, x, y, text, size=24, fill="#4E7BA6", fg="#FFFCF4"):
    # Rounded pill label with centered text.
    w = 26 + size * 0.62 * max(1, len(text)) * 0.62
    api.box(x - w / 2, y - size * 0.8, w, size * 1.6, fill, size * 0.8)
    api.text(text, x, y + size * 0.32, size, fg, True, "center")
'''),
    ("Stage Backdrop Component", ["layout"], '''def draw_stage(api, t, top="#2B2A33", floor="#3A3944"):
    # Theater backdrop with a warm spotlight pool.
    api.clear(top)
    api.rect(0, 430, 1280, 290, floor)
    api.circle(640, 620, 220, "#E8B44C33")
    api.circle(640, 620, 120, "#E8B44C44")
    api.line(0, 430, 1280, 430, "#E8B44C55", 2)
'''),
]


def snippet_assets():
    out = []
    for name, tags, code in SNIPPETS:
        out.append(dict(
            kind="snippet", name=name, tags=list(tags),
            description=f"Reusable code component: {name}.",
            code=code, data=dict(component=name),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    for name, top, bottom, orb, waves in [
        ("Dawn tide", "#903751", "#ffb572", "#ffefac", "#451d41"),
        ("Alpine mist", "#326579", "#b2e3c6", "#f6ffe6", "#163440"),
        ("Indigo moon", "#151c40", "#7361b7", "#fff8dd", "#12112b"),
        ("Coral dunes", "#f77c65", "#ffe7ac", "#fffceb", "#a02f42"),
    ]:
        code = f"""import math

def draw(canvas, t, progress, scene, api):
    api.box(-12, -12, 1304, 744, "{top}", 0, "{bottom}")
    api.circle(840, 220 + 130 * progress, 103, "{orb}")
    for i in range(4):
        pts = [(-20, 740)]
        for x in range(-20, 1320, 10):
            phase = x / 165 + i * 1.8 + t * (i + 1) * .08
            pts.append((x, 375 + i * 70 + 63 * math.sin(phase)))
        pts.append((1320, 740))
        api.polygon(pts, "{waves}" + ["51", "7e", "ac", "ff"][i])
"""
        out.append(dict(kind="snippet", name=name, tags=["background","landscape"],
                        description=f"Animated sky from {top} to {bottom}, one descending {orb} sun and four translucent {waves} sine-wave dunes moving in parallax. Fill the full canvas without text.",
                        code=code, data=dict(background=top), origin="builtin",
                        source="MotionStudio starter backgrounds"))
    return out


DIALOGUE_SETS = [
    ("Narration Intro", ["narration"], [
        {"speaker": "Narrator", "text": "Every story starts with a single frame.", "direction": "warm, unhurried", "start": 0.6},
        {"speaker": "Narrator", "text": "This one starts with yours.", "direction": "warm, inviting", "start": 3.4},
    ]),
    ("Two-Hander Banter", ["duo"], [
        {"speaker": "Mara", "text": "The signal started three nights ago.", "direction": "curious, measured", "start": 0.4},
        {"speaker": "Bo", "text": "And nobody logged it?", "direction": "surprised, quick", "start": 2.9},
        {"speaker": "Mara", "text": "Nobody was watching the sky.", "direction": "quiet, mysterious", "start": 4.4},
    ]),
    ("Promo Voiceover", ["promo"], [
        {"speaker": "Voice", "text": "Meet the studio that thinks in frames.", "direction": "confident announcer", "start": 0.3},
        {"speaker": "Voice", "text": "MotionStudio. Build it, move it, ship it.", "direction": "energetic, punchy", "start": 3.0},
    ]),
    ("Explainer Q&A", ["tutorial"], [
        {"speaker": "Guide", "text": "So how does the timeline actually work?", "direction": "friendly, conversational", "start": 0.5},
        {"speaker": "Guide", "text": "Scenes become clips. Clips become cuts.", "direction": "clear teaching pace", "start": 2.6},
        {"speaker": "Guide", "text": "Try trimming one right now.", "direction": "encouraging", "start": 5.0},
    ]),
]


def dialogue_assets():
    out = []
    for name, tags, lines in DIALOGUE_SETS:
        out.append(dict(
            kind="dialogue", name=name, tags=list(tags),
            description=f"Dialogue script template '{name}' with {len(lines)} lines.",
            code=elements.REFERENCE_CODE["dialogue"],
            data=dict(lines=[dict(d, id=f"l{i}") for i, d in enumerate(lines, 1)]),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out


# ---------------------------------------------------------------- orchestration

def all_assets():
    """All built-in starter assets: each with prompt + code (REQ PROMPT-4)."""
    groups = [
        style_assets(), character_assets(), effect_assets(), animation_assets(),
        sound_assets(), palette_assets(), scene_assets(), snippet_assets(), dialogue_assets(),
    ]
    out = []
    counters = {}
    for group in groups:
        for a in group:
            kind = a["kind"]
            counters[kind] = counters.get(kind, 0) + 1
            a["id"] = f"b{kind[:4]}{counters[kind]:03d}"
            extra_prompt = a.pop("extra_prompt", "")
            instructions = (
                f"Create the built-in asset '{a['name']}' ({elements.KIND_LABELS.get(kind, kind)}). "
                f"{a['description']} Follow the house motion language and the code contract exactly."
            )
            if kind == "sound" and extra_prompt:
                instructions += f" External-generation prompt (for richer audio): {extra_prompt}"
            a["prompt"] = elements.build_prompt(
                kind, action="create", instructions=instructions, data=a["data"], code="",
                context={"asset id": a["id"], "origin": "built-in starter library"},
            )
            out.append(a)
    return out


def seed():
    """Insert built-in assets once (idempotent by origin+name)."""
    from . import store as _store
    existing = {(a.get("kind"), a.get("name")) for a in _store.list_elements() if a.get("origin") == "builtin"}
    fresh = 0
    for a in all_assets():
        if (a["kind"], a["name"]) in existing:
            continue
        doc = elements.element(
            a["kind"], a["name"], code=a["code"], prompt=a["prompt"], data=a["data"],
            tags=a["tags"], description=a["description"],
            origin="builtin", source=a["source"],
        )
        doc["id"] = a["id"]
        _store.put_element(doc)
        fresh += 1
    return fresh
