"""Offline regressions for story drafts, automation and media portability."""

import copy
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import HTTPException

from api import main, narration, planning, store, voice


@pytest.fixture
def story(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "chat_directory", lambda: tmp_path)
    raw = json.loads(
        (Path(__file__).parents[1] / "api/example.json").read_text("utf-8")
    )
    raw.update(
        id="story_test",
        seriesId="series_test",
        audio=[],
        plan={"brief": "A short tour"},
    )
    raw["scenes"] = [
        dict(raw["scenes"][0], id="intro", duration=2, dialogue=[], layers=[])
    ]
    return main.validate(raw)


def test_pasted_storyboard_creates_independent_candidate(story, monkeypatch):
    def unexpected(*args, **kwargs):
        pytest.fail("A pasted reply must never dispatch to a backend")

    monkeypatch.setattr(planning.generation, "run_generation", unexpected)
    req = planning.RunIn(
        project=story,
        action="storyboard",
        pastedReply=json.dumps([{"name": "Opening", "duration": 4, "part": "Tour"}]),
    )
    original = copy.deepcopy(story)
    run = {"id": "demo", "status": "queued", "steps": [], "projectId": story["id"]}
    planning._execute(run, req)
    saved = planning._load("demo")
    assert saved["status"] == "done", saved.get("error")
    assert saved["candidate"]["scenes"][0]["part"] == "Tour"
    assert saved["candidate"]["scenes"][0]["id"] == "intro"
    assert saved["steps"][0]["model"] == "Pasted reply"
    assert story == original


def test_schedule_pins_story_and_cancel_survives_stale_worker(story):
    at = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    req = planning.RunIn(project=story, action="render", at=at, repeat="weekly")
    rid = planning.start_run(story["id"], req)["id"]
    story["name"] = "After scheduling"
    saved = planning._load(rid)
    assert saved["request"]["project"]["name"] != story["name"]
    assert saved["status"] == "scheduled"
    assert planning.cancel_run(story["id"], rid)["status"] == "cancelled"
    assert not planning._save({**saved, "status": "running"})
    assert planning._load(rid)["status"] == "cancelled"


@pytest.mark.parametrize(
    "fields",
    [
        {"action": "narrate"},
        {"action": "scene", "sceneId": "missing"},
        {"action": "script", "repeat": "weekly"},
        {"action": "render", "pastedReply": "text"},
        {"action": "render", "at": "2030-01-15T15:00:00"},
    ],
)
def test_invalid_requests_never_queue(story, fields):
    with pytest.raises(HTTPException) as err:
        planning.start_run(story["id"], planning.RunIn(project=story, **fields))
    assert err.value.status_code == 422
    assert not planning.list_runs(story["id"])


def test_narration_preserves_manual_captions_and_retimes_other_audio(
    story, monkeypatch
):
    story["plan"].update(kokoroVoice="A", kokoroSpeed=1.1)
    first = story["scenes"][0]
    first["dialogue"] = [
        dict(
            id="line",
            speaker="Guide",
            text="Welcome",
            start=0,
            voice="B",
            speed=0.8,
            audio="/media/voice-old.wav",
        )
    ]
    story["scenes"].append(dict(first, id="next", dialogue=[], caption="", voice=""))
    story["audio"] = [
        dict(kind="voice", scene="intro", src="/media/voice-old.wav", start=0),
        dict(kind="sound", scene="next", src="/media/other.wav", start=0),
    ]
    story["captionCues"] = [
        dict(start=0, end=1, text="Old", audioRef="/media/voice-old.wav"),
        dict(start=1, end=2, text="Manual", audioRef=""),
        dict(
            start=2,
            end=3,
            text="Next",
            audioRef="/media/other.wav",
            words=[dict(text="Next", start=2, end=3)],
        ),
    ]
    monkeypatch.setattr(
        voice, "list_voices", lambda: {"voices_for_language": {"en": ["A", "B"]}}
    )

    def synth(text, name, speed, **kwargs):
        assert (name, speed) == ("B", 0.8)
        src = "/media/voice-new.wav"
        return dict(
            duration=4,
            asset={"src": src},
            cue=dict(src=src, kind="voice", scene="intro", start=0),
            caption=dict(start=0, end=4, text=text, audioRef=src),
        )

    monkeypatch.setattr(voice, "generate_voice", synth)
    narration.narrate(story)
    captions = story["captionCues"]
    assert [c["text"] for c in captions] == ["Welcome", "Manual", "Next"]
    assert captions[1]["start"] == 1
    assert captions[2]["words"][0]["start"] == pytest.approx(4.12)
    assert [a["src"] for a in story["audio"]] == [
        "/media/other.wav",
        "/media/voice-new.wav",
    ]


def test_bundle_remaps_rig_header_and_draw_data_only():
    src = "/media/head.png"
    code = '# MotionStudio rig [{"bones":[{"src":"/media/head.png"}]},{}]\nBONES = [["/media/head.png"]]'
    assert main._rig_images(code) == {src}
    mapped = main._remap_rig(code, {src: "/media/copy.png"})
    assert mapped.count("/media/copy.png") == 2
    assert src not in mapped
    assert not main._rig_images('# MotionStudio rig ["/media/../private.png"]')
    assert (
        main._remap_rig('text = "/media/head.png"', {src: "/media/copy.png"})
        == 'text = "/media/head.png"'
    )
