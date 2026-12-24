"""Resolve library references from the saved selection into editable v1 fields."""

import json
from contextvars import ContextVar
from uuid import uuid4

from . import store

snapshot = ContextVar("story_library", default=None)


def freeze(project):
    refs = set(project.get("plan", {}).get("refs", []))
    if not refs:
        return {}
    items = {a["src"]: a for a in store.rows("assets") if a["src"] in refs}
    items.update({a["id"]: a for a in store.list_elements() if a["id"] in refs})
    return items


def _apply_clip(layers, clip):
    for layer in layers:
        program = layer.get("code", "")
        if not program.startswith("# MotionStudio rig "):
            continue
        header, body, seconds, source = program.split("\n", 3)
        rig, _ = json.loads(header.removeprefix("# MotionStudio rig "))
        if rig["family"] != clip["family"]:
            continue
        bones = json.loads(body.removeprefix("BONES = "))
        if not set(clip["keys"]).issubset({b[0] for b in bones}):
            continue
        for bone in bones:
            bone[9] = clip["keys"].get(bone[0], [0] * 5)
        layer["code"] = "\n".join(
            (
                "# MotionStudio rig " + store.dump([rig, clip]),
                "BONES = " + store.dump(bones),
                "SECONDS = " + str(float(clip["seconds"])),
                source,
            )
        )
        return
    raise ValueError("Add a compatible rig to the scene before using a bone animation.")


def uid():
    return uuid4().hex[:16]


def bind_references(project, scenes, proposed):
    selected = project.get("plan", {}).get("refs", [])
    if not selected:
        return scenes
    items = snapshot.get()
    if items is None:
        items = freeze(project)
    for scene, raw in zip(scenes, proposed):
        requested = raw.get("use") or []
        if not isinstance(requested, list):
            raise ValueError("Scene use must be an array of library references.")
        targets = [key for key in selected if key in requested]
        effects = []
        clips = []
        for key in targets:
            asset = items.get(key) if key.startswith("/") else None
            item = items.get(key) if not key.startswith("/") else None
            if not item and not asset:
                raise ValueError(
                    f"Missing selected reference {key}. Choose another in the library."
                )
            name = (asset or item)["name"]
            kind = (asset or item)["kind"]
            data = (item or {}).get("data", {})
            code = (item or {}).get("code", "")
            if kind in ("image", "video", "character"):
                src = asset["src"] if asset else data.get("src", "")
                existing = next(
                    (
                        l
                        for l in scene["layers"]
                        if l.get("origin") == key or (src and l.get("src") == src)
                    ),
                    None,
                )
                if existing:
                    existing.update(code=code, origin=key)
                else:
                    layer = dict(
                        id=uid(),
                        origin=key,
                        name=name,
                        type=kind,
                        text="",
                        src=src,
                        x=50,
                        y=50,
                        size=70,
                        rotation=0,
                        opacity=1,
                        color="#FFFFFF",
                        font="Arial",
                        motion="",
                        effect="",
                        hidden=False,
                        code=code,
                    )
                    scene["layers"].insert(0, layer)
            elif kind in ("style", "palette"):
                if not any(x["id"] == key for x in project["styles"]):
                    project["styles"].append(
                        dict(
                            id=key,
                            name=name,
                            description=item["description"],
                            colors=data.get("colors", []),
                            background=data.get("background") or scene["background"],
                            font=data.get("font", "Arial"),
                            guidance=data.get("guidance", ""),
                            source=item.get("source", ""),
                            code=code,
                        )
                    )
                scene["style"] = key
                scene["background"] = data.get("background") or scene["background"]
            elif kind == "animation" and data.get("boneClip"):
                clips.append(data["boneClip"])
            elif kind in ("animation", "effect"):
                slot = "motion" if kind == "animation" else "effect"
                if not any(x["id"] == key for x in project["presets"]):
                    project["presets"].append(
                        dict(
                            id=key,
                            name=name,
                            kind=slot,
                            code=code,
                            action="Keyframes" if slot == "motion" else "Shadow",
                            duration=data.get("duration", 2),
                            delay=data.get("delay", 0),
                            intensity=data.get("intensity", 1),
                            easing=data.get("easing", "linear"),
                            loop=bool(data.get("loop")),
                            frames=data.get("frames", []),
                        )
                    )
                effects.append((slot, key))
            elif kind == "scene":
                scene["code"] = code
            elif kind == "dialogue":
                scene["dialogue"] = [
                    dict(
                        id=uid(),
                        speaker=d.get("speaker", ""),
                        text=d["text"],
                        start=d.get("start", 0),
                        direction=d.get("direction", ""),
                        voice=d.get("voice", ""),
                    )
                    for d in data.get("lines", [])
                ]
            elif kind in ("audio", "sound"):
                project["audio"].append(
                    dict(
                        id=uid(),
                        name=name,
                        kind="sound",
                        src=key if asset else "",
                        scene=scene["id"],
                        start=0,
                        trim=0,
                        duration=scene["duration"],
                        volume=1,
                        fade=0,
                        loop=False,
                        muted=False,
                        prompt={},
                        code=code,
                    )
                )
        for slot, key in effects:
            scene["layers"][0][slot] = key
        for clip in clips:
            _apply_clip(scene["layers"], clip)
    return scenes
