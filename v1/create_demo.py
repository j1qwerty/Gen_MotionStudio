"""Regenerate the original landscape plates, transparent artwork, score and sample project."""

import json
import math
import random
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).parent
OUT = ROOT / "web-astra/public/art"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 2400, 1350


def rgb(s):
    return np.array(list(bytes.fromhex(s)), float)


def tint(a, b, t):
    return tuple(np.clip(np.array(a) * (1 - t) + np.array(b) * t, 0, 255).astype(int))


def plate(i, colors, sx, sy, r, water):
    rng = random.Random(956 + i)
    gen = np.random.default_rng(i)
    a, b, c, d, e, f, g, h, j = map(rgb, colors.split())
    stops = [0, 0.28, 0.51, 0.65, 0.85, 1]

    def grad(cols):
        return np.stack(
            [np.interp(np.arange(H) / H, stops, channel) for channel in zip(*cols)],
            axis=-1,
        )[:, None, :]

    Y, X = np.mgrid[:H, :W].astype("float32")
    X /= W
    Y /= H
    dist = ((X - sx) ** 2 * (W / H) ** 2 + (Y - sy) ** 2) ** 0.5
    sky = grad([a, b, c, d, c, e])
    sky = (
        sky
        + (np.minimum(1, r * 1.8 / (dist + 0.03)) ** 2)[:, :, None] * (d - sky) * 0.48
    )
    canvas = Image.fromarray(sky.astype("uint8"))
    draw = ImageDraw.Draw(canvas)
    if i in (1, 4):
        for _ in range(510):
            x, y = rng.random() * W, rng.random() * H * 0.5
            radius = rng.choice([0.6, 1, 1.4, 2.1])
            draw.ellipse(
                (x - radius, y - radius, x + radius, y + radius),
                fill=tint(a, d, rng.random() * 0.9),
            )
    draw.ellipse(
        (sx * W - r * H, sy * H - r * H, sx * W + r * H, sy * H + r * H),
        fill=tuple(d.astype(int)),
    )

    # Long wisps of lit cloud, with eroded edges
    def noise(n=600, rough=0.57):
        return sum(
            gen.normal(size=1) * 0
            + np.interp(np.linspace(0, k, n), np.arange(k + 1), gen.normal(size=k + 1))
            * rough**u
            for u, k in enumerate((5, 11, 23, 44, 96, 181, 388, 690))
        )

    for _ in range(46):
        x = rng.uniform(-0.25, 1.1) * W
        y = rng.uniform(0.08, 0.47) * H
        span = rng.uniform(0.05, 0.48) * W
        depth = rng.uniform(0.001, 0.023) * H
        q = noise(320)
        z = np.arange(320) / 320
        points = [
            (
                x + span * t,
                y
                - depth * (1 + v * 0.4) * math.sin(t * math.pi) ** 1.6
                + span * 0.018 * t,
            )
            for t, v in zip(z, q)
        ]
        points += [
            (
                x + span * t,
                y + span * 0.018 * t + depth * 0.15 * v * math.sin(t * math.pi),
            )
            for t, v in zip(z[::-1], q[::-1])
        ]
        draw.polygon(
            points,
            fill=tint(
                canvas.getpixel((int(max(0, min(W - 1, x))), int(y))),
                d,
                rng.uniform(0.06, 0.31),
            ),
        )

    def tree(x, y, height, color):
        width = height * rng.uniform(0.09, 0.21)
        draw.polygon(
            [
                (x, y - height * 1.04),
                (x - height * 0.02, y + 3),
                (x + height * 0.019, y + 3),
            ],
            fill=color,
        )
        for sign in [-1, 1]:
            pts = [(x, y - height)]
            for n in range(int(min(56, 5 + height * 0.1))):
                t = (n + 1) / int(min(56, 5 + height * 0.1))
                w = width * (0.04 + t**0.89) * sign * rng.uniform(0.52, 1.32)
                yy = y - height * (1 - t * 0.94)
                pts.extend(
                    [
                        (x + 0.2 * w, yy - height * 0.055),
                        (x + w * 0.76, yy - height * rng.uniform(0.012, 0.044)),
                        (x + w, yy),
                        (x + w * 0.49, yy - height * 0.011),
                        (x + w * 0.79, yy + height * 0.021),
                    ]
                )
            draw.polygon(pts + [(x, y)], fill=color)

    # Alpine silhouettes recede through luminous haze
    waterline = int(H * water)
    for k in range(8):
        mid = 0.45 + math.sin(k * 2 + i) * 0.15
        rough = noise(W, 0.59)
        slope = (np.abs(np.arange(W) / W - mid) * 1.77) ** 1.25
        heights = (
            0.46
            + 0.061 * k
            - (0.19 + 0.014 * k) * slope
            + 0.043 * rough
            + 0.038 * math.sin(i + k)
        ) * H
        if k == 0:
            heights -= 0.034 * H
        if k > 4:
            heights += np.sin(np.arange(W) / W * 5 + i + k * 3.5) * 0.083 * H
        if water < 1:
            heights = np.minimum(heights, waterline + 15 - k * 2)
        base = [
            tint(c, e, 0.31),
            tint(c, e, 0.65),
            tuple(e.astype(int)),
            tint(e, f, 0.68),
            tuple(f.astype(int)),
            tuple(g.astype(int)),
            tuple(h.astype(int)),
            tuple(j.astype(int)),
        ][k]
        ridge = Image.new("L", (W, H))
        original = draw
        draw = ImageDraw.Draw(ridge)
        draw.polygon([(0, H), *enumerate(heights), (W, H)], fill=255)
        if k >= 2:
            for x in range(0, W, max(1, int(1.6 ** (k - 3)))):
                ht = rng.uniform(1, 2.4) * 1.85 ** (k - 1)
                if heights[x] < waterline - 8:
                    tree(x, heights[x] + 2, ht, 255)
        draw = original
        shade = Image.fromarray(
            np.broadcast_to(
                np.array(
                    [
                        tint(
                            base,
                            c,
                            (max(0, min(1, (yy / H - (0.32 + k * 0.059)) / 0.36))) ** 2
                            * (0.46 if k < 5 else 0.10),
                        )
                        for yy in range(H)
                    ],
                    "uint8",
                )[:, None, :],
                (H, W, 3),
            )
        )
        canvas.paste(shade, mask=ridge)
        draw = ImageDraw.Draw(canvas)
    if water < 1:
        ar = np.array(canvas)
        for y in range(waterline, H):
            t = (y - waterline) / (H - waterline)
            row = ar[int(waterline - (y - waterline) * 0.93) - 1]
            xx = np.clip(
                np.arange(W) + (gen.normal(size=W) * 5 + math.sin(y) * 9) * t, 0, W - 1
            ).astype(int)
            ar[y] = row[xx] * 0.65 + (0.55 * c + 0.45 * f) * 0.35
        canvas = Image.fromarray(ar)
        draw = ImageDraw.Draw(canvas)
        for _ in range(3200):
            x = rng.randrange(W)
            y = rng.randrange(waterline, H)
            col = tint(
                canvas.getpixel((x, y)),
                d if abs(x / W - sx) < rng.uniform(0.01, 0.075) else c,
                rng.uniform(0.06, 0.54),
            )
            draw.line(
                (x, y, x + rng.random() * 65, y), fill=col, width=rng.choice([1, 2, 3])
            )
    for side in (0, 1):
        end = rng.uniform(0.14, 0.38)
        if i == 0:
            end = 0.28 if not side else 0.33
        lip = noise(W)
        col = tuple(j.astype(int))
        pts = []
        for v in range(int(W * end)):
            x = W - v if side else v
            y = H * (0.74 + v / W / end * 0.27 + 0.014 * lip[v])
            pts.append((x, y))
            if v % 7 == 0:
                tree(x, y + 5, rng.uniform(65, 330) * (1 - v / W / end) ** 1.15, col)
        draw.polygon(pts + [(pts[-1][0], H), (pts[0][0], H)], fill=col)
        for x, height in [(0.034, 0.43), (0.094, 0.28), (0.122, 0.23), (0.17, 0.19)]:
            tree(
                int((1 - x if side else x) * W),
                H * 0.92,
                H * height * rng.uniform(0.65, 1.34),
                col,
            )
    ar = np.array(canvas).astype("float32")
    ar += gen.normal(size=(H, W, 1)).astype("float32") * 4.3
    Image.fromarray(np.clip(ar, 0, 255).astype("uint8")).resize(
        (1920, 1080), Image.Resampling.LANCZOS
    ).save(OUT / f"vista{i}.jpg", quality=92)


def flock():
    image = Image.new("RGBA", (820, 320))
    draw = ImageDraw.Draw(image)
    for x, y, w in [
        (80, 167, 54),
        (214, 88, 81),
        (318, 150, 34),
        (448, 230, 56),
        (516, 104, 48),
        (634, 164, 28),
        (742, 57, 34),
    ]:
        pts = [
            (-1, -0.36),
            (-0.66, -0.32),
            (-0.3, -0.22),
            (0, -0.04),
            (0.46, -0.38),
            (0.69, -0.43),
            (1, -0.39),
            (0.47, -0.24),
            (0.04, 0.13),
            (-0.1, 0.1),
            (-0.56, -0.2),
        ]
        draw.polygon([(x + a * w, y + b * w) for a, b in pts], fill="#201e2b")
    image.save(OUT / "birds.png")


def score():
    sr = 24000
    t = np.arange(sr * 30) / sr
    buf = np.zeros_like(t)
    for m, chord in enumerate(
        [
            (50, 57, 61, 64),
            (47, 54, 57, 62),
            (43, 50, 57, 59),
            (45, 52, 57, 61),
            (50, 57, 61, 66),
        ]
    ):
        for j, note in enumerate(chord):
            z = np.maximum(0, t - 6 * m - 0.14 * j)
            f = 440 * 2 ** ((note - 69) / 12)
            env = (1 - np.exp(-z * 1.45)) * np.exp(-z * 0.29)
            buf += (
                0.108
                * env
                * (
                    np.sin(math.tau * f * z)
                    + 0.41 * np.sin(math.tau * (f + 0.41) * z)
                    + 0.14 * np.sin(math.tau * 2 * f * z)
                )
            )
        for k in range(8):
            z = np.maximum(0, t - 6 * m - k * 0.75)
            f = 440 * 2 ** ((chord[[2, 1, 3, 2, 0, 1, 2, 1][k]] + 12 - 69) / 12)
            buf += (
                0.082
                * (1 - np.exp(-z * 32))
                * np.exp(-z * 1.83)
                * np.sin(math.tau * f * z)
            )
    buf *= np.clip((30 - t) / 2, 0, 1)
    with wave.open(str(OUT / "horizon.wav"), "wb") as file:
        file.setparams((1, 2, sr, 0, "NONE", ""))
        file.writeframes((buf * 32000).astype("<i2").tobytes())
    (OUT / "peaks.json").write_text(
        json.dumps(
            (np.abs(buf.reshape(1200, -1)).max(axis=1) * 225).astype(int).tolist()
        )
    )


def sample():
    scenes = []
    styles = []
    presets = []
    names = ["First light", "Blue hour", "Evergreen", "Alpenglow", "After dark"]
    titles = [
        "Into the Wild",
        "The Crossing",
        "Evergreen",
        "Golden Hour",
        "Under the Stars",
    ]
    for i, (name, cols) in enumerate(
        zip(["Ember", "Moonstone", "Jade", "Saffron", "Midnight"], palettes)
    ):
        styles.append(
            dict(
                id=f"s{i}",
                name=name,
                description=names[i] + " · layered landscape",
                background=f"/art/vista{i}.jpg",
                colors=["#" + c for c in cols.split()[::2]],
                font="Georgia",
                guidance="Center the title above the valley floor. Leave the sky open.",
                source="Original artwork · MotionStudio",
            )
        )
    for action in [
        "Rise",
        "Fade",
        "Zoom",
        "Drift",
        "Bounce",
        "Spin",
        "Keyframes",
        "Shadow",
        "Glow",
        "Blur",
        "Grayscale",
    ]:
        presets.append(
            dict(
                id=action.lower(),
                name=action,
                kind="effect" if len(presets) >= 7 else "motion",
                action=action,
                duration=6 if action in ["Zoom", "Drift"] else 1.2,
                delay=0,
                easing="ease-out",
                intensity=0.28 if action == "Zoom" else 1,
                loop=False,
                frames=[
                    dict(time=t, x=t * 12, y=-t * 4, rotation=0, scale=1, opacity=1)
                    for t in (0, 1)
                ]
                if action == "Keyframes"
                else [],
            )
        )
    bird = dict(
        id="birds",
        name="Wild geese",
        type="character",
        src="/art/birds.png",
        x=27,
        y=25,
        text="",
        color="#ffffff",
        size=18,
        font="Arial",
        rotation=-6,
        opacity=0.88,
        motion="drift",
        effect="",
        hidden=False,
    )
    for i, name in enumerate(names):
        layers = [
            dict(bird, id="flock" + str(i), x=24 if i % 2 == 0 else 63, y=22 + i * 1.4),
            dict(
                bird,
                id="title" + str(i),
                type="text",
                name="Title",
                text=titles[i],
                src="",
                x=50,
                y=53,
                size=13.8 if i == 0 else 11.7,
                font="Georgia",
                rotation=0,
                motion="zoom",
                opacity=1,
                color="#fff9ed",
                effect="shadow",
            ),
            dict(
                bird,
                id="subtitle" + str(i),
                type="text",
                name="Subtitle",
                text=[
                    "A   V I S U A L   J O U R N E Y",
                    "B E Y O N D   T H E   S H O R E",
                    "T H R O U G H   T H E   P I N E S",
                    "F O L L O W   T H E   S U N",
                    "T H E   E N D",
                ][i],
                src="",
                x=50,
                y=66,
                size=2.6,
                rotation=0,
                motion="",
                opacity=1,
                color="#fff9ed",
                effect="shadow",
            ),
        ]
        scenes.append(
            dict(
                id=f"scene{i}",
                name=name,
                duration=[6, 5, 7, 6, 6][i],
                background=styles[i]["background"],
                style=styles[i]["id"],
                camera=["Push in", "Pan left", "Pull out", "Pan right", "Push in"][i],
                transition="Cut" if i == 0 else "Fade",
                prompt="A quiet mountain landscape at "
                + name.lower()
                + ", with distant birds and layers of mist.",
                voice="",
                caption="",
                layers=layers,
            )
        )
    p = dict(
        version=1,
        id="wilderness",
        name="Into the Wild",
        tags=["Nature", "Travel"],
        archived=False,
        width=1920,
        height=1080,
        fps=30,
        styles=styles,
        scenes=scenes,
        presets=presets,
        characters=[bird],
        templates=[],
        speech=False,
        voice="",
        captions=False,
        markers=[],
        audio=[
            dict(
                id="score",
                name="Distant Horizons",
                kind="music",
                src="/art/horizon.wav",
                scene="",
                start=0,
                trim=0,
                duration=30,
                volume=0.8,
                fade=0.6,
                loop=False,
                muted=False,
                prompt={
                    "Mood": "Atmospheric",
                    "Tempo": "80 BPM",
                    "Instruments": "Warm synth pads and soft keys",
                },
            )
        ],
    )
    (ROOT / "api/example.json").write_text(json.dumps(p, indent=2), encoding="utf-8")


palettes = [
    "d64b47 ff9263 ffd998 fff3c9 e8885c ad4c43 692e39 352131 141822",
    "172745 517697 c6dcd9 fff6df 6e97ae 405773 273952 17253d 0d162e",
    "315755 77b5a8 ffe4a6 fff5c7 8ea889 4e8072 24605c 164345 092a32",
    "b84834 ff992e ffd76e fffbd6 e58737 bb5134 763536 482337 27192c",
    "121532 403971 b785a6 fff0d8 77608f 524878 33285b 231f41 0e1226",
]
if __name__ == "__main__":
    sample()
    flock()
    score()
    for i, (sx, sy, r, water) in enumerate(
        [
            (0.62, 0.30, 0.132, 0.777),
            (0.28, 0.28, 0.075, 0.67),
            (0.64, 0.25, 0.08, 1.1),
            (0.35, 0.33, 0.19, 0.74),
            (0.68, 0.22, 0.092, 0.72),
        ]
    ):
        plate(i, palettes[i], sx, sy, r, water)
