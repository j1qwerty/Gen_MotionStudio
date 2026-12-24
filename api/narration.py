"""Local dialogue generation for an isolated plan candidate."""

import uuid
from . import voice


def cue_offsets(project):
    starts = {}
    cursor = 0
    for scene in project["scenes"]:
        starts[scene["id"]] = cursor
        cursor += scene["duration"]
    return {
        cue["src"]: starts.get(cue.get("scene"), 0) + cue.get("start", 0)
        for cue in project["audio"]
        if cue.get("src")
    }


def reflow_captions(project, before):
    """Move captions attached to scene audio and keep independent captions fixed."""
    after = cue_offsets(project)
    kept = []
    for caption in project["captionCues"]:
        ref = caption.get("audioRef", "")
        if ref in before:
            if ref not in after:
                continue
            shift = max(-caption["start"], after[ref] - before[ref])
            for span in [caption, *caption.get("words", [])]:
                span["start"] = max(0, span["start"] + shift)
                span["end"] = max(span["start"] + 0.001, span["end"] + shift)
        kept.append(caption)
    project["captionCues"] = sorted(kept, key=lambda cue: cue["start"])


def narrate(project, cancelled=lambda: False):
    plan = project["plan"]
    default = plan["kokoroVoice"]
    languages = voice.list_voices()["voices_for_language"]
    available = {name: lang for lang, voices in languages.items() for name in voices}
    if default not in available:
        raise ValueError("Choose an available Kokoro voice for automatic narration.")
    before = cue_offsets(project)
    previous = {
        d["audio"]
        for s in project["scenes"]
        for d in s["dialogue"]
        if d.get("audio") and d["text"].strip()
    }
    previous.update(
        c["audioRef"]
        for c in project["captionCues"]
        if c.get("audioRef", "").startswith("/media/voice-")
    )
    previous.intersection_update(
        a["src"] for a in project["audio"] if a.get("kind") == "voice"
    )
    project["audio"] = [
        a
        for a in project["audio"]
        if a.get("kind") != "voice" or a["src"] not in previous
    ]
    project["captionCues"] = [
        c for c in project["captionCues"] if c.get("audioRef") not in previous
    ]
    spoken = 0
    offset = 0
    for scene in project["scenes"]:
        lines = scene["dialogue"]
        if not lines:
            fallback = scene["voice"] or scene["caption"]
            if fallback.strip():
                lines.append(
                    dict(
                        id=uuid.uuid4().hex,
                        text=fallback,
                        speaker="Narrator",
                        direction="",
                        start=0,
                    )
                )
        cursor = 0
        for line in lines:
            if cancelled():
                raise InterruptedError("Narration cancelled.")
            text = line["text"].strip()
            if not text:
                continue
            speaker = line.get("voice") if line.get("voice") in available else default
            speed = (
                line.get("speed", plan["kokoroSpeed"])
                if line.get("voice") in available
                else plan["kokoroSpeed"]
            )
            start = max(cursor, line["start"])
            result = voice.generate_voice(
                text,
                speaker,
                speed,
                scene=scene["id"],
                start=start,
                timeline_start=offset,
                speaker=line["speaker"],
                language=available[speaker],
            )
            line.update(
                start=start,
                voice=speaker,
                language=available[speaker],
                speed=speed,
                audio=result["asset"]["src"],
            )
            project["audio"].append(result["cue"])
            project["captionCues"].append(result["caption"])
            spoken += 1
            cursor = start + result["duration"] + 0.12
        scene["duration"] = max(scene["duration"], cursor)
        offset += scene["duration"]
    if not spoken:
        raise ValueError(
            "No spoken lines were returned. Add dialogue or a narration script."
        )
    reflow_captions(project, before)
    project.update(captions=True, speech=False)
    return project
