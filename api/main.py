import io
import json
import queue
import re
import threading
import time
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import store, program, elements
from . import voice, planning
from . import hyperframes
from . import transcribe
from . import ai as ai_routes
from . import preview as preview_routes
from . import generation as generation_routes
from . import tools as tools_routes  # external CLI tools (Phase 5, REQ EXT-1)
from fastapi.responses import Response
from fastapi.middleware.gzip import GZipMiddleware

ROOT = Path(__file__).resolve().parent.parent
MEDIA = store.DATA / "media"
OUT = store.DATA / "renders"
MEDIA.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)
app = FastAPI(title="MotionStudio API")
app.include_router(voice.router)
app.include_router(planning.router)
app.include_router(hyperframes.router, prefix="/api")
app.include_router(transcribe.router)
app.include_router(ai_routes.router)  # AI providers, models, stage defaults (Phase 3)
app.include_router(preview_routes.router)  # standalone preview (Phase 4, REQ CLI-3)
app.include_router(tools_routes.router)  # external CLI tools (Phase 5, REQ EXT-1..4)
app.add_middleware(GZipMiddleware,minimum_size=2048)
SAFE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4174",
        "http://localhost:4174",
        "http://127.0.0.1:8877",
        "http://localhost:8877",
    ],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@app.middleware("http")
async def local_request(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and not re.fullmatch(
        r"http://(127[.]0[.]0[.]1|localhost):(4174|4175|5173|5175|8877)", origin
    ):
        return JSONResponse(
            {"detail": "Only the local editor can make browser requests."},
            status_code=403,
        )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    if request.url.path.startswith("/media/"):
        response.headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


def now():
    return datetime.now(timezone.utc).isoformat()


class Strict(BaseModel):
    model_config = ConfigDict(
        extra="forbid", allow_inf_nan=False, strict=True, str_max_length=64000
    )


def _id(v):
    if not SAFE.fullmatch(v):
        raise ValueError("Invalid ID")
    return v


def _safe_src(v):
    if v and not re.fullmatch(r"/(art|media)/[A-Za-z0-9_. -]{1,160}", v):
        raise ValueError("Invalid asset source")
    if ".." in v.split("/"):
        raise ValueError("Unsafe path")
    return v


def _color_or_src(v):
    if not v:
        raise ValueError("Background or color cannot be empty")
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        _safe_src(v)
    return v


def _hex(v):
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        raise ValueError("Expected #rrggbb color")
    return v


class Layer(Strict):
    wink: bool = False
    origin: str = ""
    code: str = ""
    id: str
    name: str
    type: str
    text: str
    src: str
    x: float = Field(ge=-200, le=300)
    y: float = Field(ge=-200, le=300)
    size: float = Field(gt=0, le=300)
    rotation: float
    opacity: float = Field(ge=0, le=1)
    color: str
    font: str
    motion: str
    effect: str
    hidden: bool

    @field_validator("id")
    @classmethod
    def valid_id(cls, v):
        return _id(v)

    @field_validator("src")
    @classmethod
    def source_ok(cls, v):
        return _safe_src(v)

    @field_validator("color")
    @classmethod
    def color_ok(cls, v):
        return _hex(v)

    @field_validator("type")
    @classmethod
    def valid_type(cls, v):
        if v not in ("text", "image", "video", "circle", "box", "character"):
            raise ValueError("Invalid layer type")
        return v

    @field_validator("font")
    @classmethod
    def valid_font(cls, v):
        if v not in ("Georgia", "Arial", "Impact"):
            raise ValueError("Invalid font")
        return v

    @field_validator("opacity")
    @classmethod
    def valid_opacity(cls, v):
        if not 0 <= v <= 1:
            raise ValueError("Opacity must be 0..1")
        return v


class DialogueLine(Strict):
    language: str = ""
    speed: float = Field(default=1, ge=0.5, le=2)
    audio: str = ""

    @field_validator("audio")
    @classmethod
    def check_audio(cls, v):
        return _safe_src(v)

    id: str
    speaker: str
    text: str
    direction: str
    start: float = Field(ge=0, le=3600)
    voice: str = ""

    @field_validator("id")
    @classmethod
    def id_ok(cls, v):
        return _id(v)


class Scene(Strict):
    part: str = Field(default="", max_length=160)
    code: str = ""
    id: str
    name: str
    duration: float = Field(gt=0, le=3600)
    background: str
    style: str
    styles: list[str] = []  # secondary art styles (REQ STYLE-2)
    camera: str
    transition: str
    prompt: str
    voice: str
    caption: str
    layers: list[Layer]
    dialogue: list[DialogueLine] = []  # REQ DLG-1

    @field_validator("camera")
    @classmethod
    def camera_ok(cls, v):
        if v not in ("Still", "Push in", "Pull out", "Pan left", "Pan right"):
            raise ValueError("Invalid camera")
        return v

    @field_validator("id")
    @classmethod
    def id_ok(cls, v):
        return _id(v)

    @field_validator("background")
    @classmethod
    def bg_ok(cls, v):
        return _color_or_src(v)

    @field_validator("transition")
    @classmethod
    def transition_ok(cls, v):
        if v not in ("Cut", "Fade", "Wipe", "Wipe up", "Curtain", "Iris"):
            raise ValueError("Invalid transition")
        return v


class Style(Strict):
    code: str = ""
    id: str
    name: str
    description: str
    background: str
    colors: list[str]
    font: Literal["Georgia", "Arial", "Impact"]
    guidance: str
    source: str

    @field_validator("id")
    @classmethod
    def id_ok(cls, v):
        return _id(v)

    @field_validator("background")
    @classmethod
    def bg_ok(cls, v):
        return _color_or_src(v)


class Frame(Strict):
    time: float = Field(ge=0, le=1)
    x: float
    y: float
    scale: float = Field(gt=0)
    rotation: float
    opacity: float = Field(ge=0, le=1)


class Preset(Strict):
    code: str = ""
    id: str
    name: str
    kind: Literal["motion", "effect"]
    action: str
    duration: float = Field(gt=0)
    delay: float = Field(ge=0)
    easing: Literal["linear", "ease-out", "ease-in-out"]
    intensity: float = Field(ge=0, le=2)
    loop: bool
    frames: list[Frame]

    @field_validator("id")
    @classmethod
    def id_ok(cls, v):
        return _id(v)

    @field_validator("action")
    @classmethod
    def action_ok(cls, v, info):
        kind = info.data.get("kind")
        opts = (
            ("Rise", "Fade", "Zoom", "Drift", "Bounce", "Spin", "Keyframes")
            if kind == "motion"
            else ("Shadow", "Glow", "Blur", "Grayscale")
        )
        if v not in opts:
            raise ValueError("Invalid preset action")
        return v


class Cue(Strict):
    code: str = ""
    id: str
    name: str
    kind: Literal["music", "voice", "sound"]
    src: str
    scene: str
    start: float = Field(ge=0)
    trim: float = Field(ge=0)
    duration: float = Field(ge=0)
    volume: float = Field(ge=0, le=2)
    fade: float = Field(ge=0)
    loop: bool
    muted: bool
    prompt: dict[str, str]

    @field_validator("id")
    @classmethod
    def id_ok(cls, v):
        return _id(v)

    @field_validator("src")
    @classmethod
    def src_ok(cls, v):
        return _safe_src(v)


class Note(Strict):
    id: str
    sceneId: str
    time: float = Field(ge=0, le=3600)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    text: str = Field(max_length=4000)
    include: bool = True


class StoryPlan(Strict):
    kokoroVoice: str = Field(default="", max_length=100)
    kokoroSpeed: float = Field(default=1,ge=0.5,le=2)
    skill: str = Field(default="",max_length=12000)
    brief: str = ""
    script: str = ""
    language: str = "English"
    targetSeconds: int = Field(default=30, ge=1, le=3600)
    refs: list[str] = Field(default_factory=list, max_length=250)
    notes: list[Note] = Field(default_factory=list, max_length=500)

    @field_validator("refs")
    @classmethod
    def check_refs(cls, values):
        return [_safe_src(v) if v.startswith("/") else _id(v) for v in values]


class Project(Strict):
    seriesId: str = Field(default="", pattern=r"^[A-Za-z0-9_-]{0,64}$")
    seriesName: str = Field(default="", max_length=250)
    plan: StoryPlan = Field(default_factory=StoryPlan)
    quality: Literal["auto", "draft", "high", "master"] = "auto"
    crf: int | None = Field(default=None, ge=0, le=51)
    captionCues: list[voice.CaptionCue] = Field(default_factory=list)
    captionStyle: str = ""
    captionStyles: list[voice.CaptionStyle] = Field(default_factory=list)
    code: str = ""
    version: Literal[1]
    id: str
    name: str
    tags: list[str]
    archived: bool
    width: int = Field(gt=0, le=7680)
    height: int = Field(gt=0, le=4320)
    fps: int = Field(gt=0, le=120)
    mode: Literal["code", "mixed", "video"] = "mixed"  # REQ MODE-1
    styles: list[Style]
    scenes: list[Scene]
    presets: list[Preset]
    characters: list[Layer]
    templates: list[Scene]
    audio: list[Cue]
    speech: bool
    voice: str
    captions: bool
    markers: list[float]

    @model_validator(mode="after")
    def refs(self):
        if self.version != 1 or not SAFE.fullmatch(self.id):
            raise ValueError("Invalid version or project id")
        allids = []
        for group in (
            self.styles,
            self.scenes,
            self.presets,
            self.characters,
            self.templates,
            self.audio,
        ):
            allids += [x.id for x in group]
        for scene in self.scenes + self.templates:
            allids += [l.id for l in scene.layers]
        for scene in self.scenes + self.templates:
            allids += [d.id for d in scene.dialogue]
        for scene in self.scenes + self.templates:
            known = {x.id for x in self.styles}
            if scene.style and scene.style not in known:
                raise ValueError("Unknown style reference")
            for sid in scene.styles:
                if sid not in known:
                    raise ValueError("Unknown secondary style reference")
            for l in scene.layers:
                pmap = {x.id: x.kind for x in self.presets}
                if l.motion and pmap.get(l.motion) != "motion":
                    raise ValueError("Unknown motion reference")
                if l.effect and pmap.get(l.effect) != "effect":
                    raise ValueError("Unknown effect reference")
        if not self.scenes:
            raise ValueError("Project must contain at least one scene")
        scene_ids = {s.id for s in self.scenes}
        if any(a.scene and a.scene not in scene_ids for a in self.audio):
            raise ValueError("Unknown audio scene reference")
        if any(s.duration <= 0 for s in self.scenes + self.templates):
            raise ValueError("Scene duration must be positive")
        if self.width % 2 or self.height % 2:
            raise ValueError("Video dimensions must be even")
        if len(self.scenes) > 250 or sum(a.duration for a in self.scenes) > 3600:
            raise ValueError("Limit each video to 250 scenes and one hour")
        if any(len(scene.layers) > 100 for scene in self.scenes + self.templates):
            raise ValueError("Limit scenes to 100 layers")
        for style in self.styles:
            for color in style.colors:
                _hex(color)
        for preset in self.presets:
            times = [frame.time for frame in preset.frames]
            if times != sorted(set(times)):
                raise ValueError("Use distinct keyframe times in increasing order")
        if len(allids) != len(set(allids)):
            raise ValueError("Duplicate ids")
        return self


def validate(p):
    try:
        data=Project.model_validate(p).model_dump(mode="json")
        for item in [data,*data["characters"],*data["styles"],*data["presets"],*data["audio"],*data["scenes"],*data["templates"],*(l for scene in data['scenes']+data['templates'] for l in scene['layers'])]:
            if item.get("code"):
                program.check(item["code"],"audio" if "trim" in item else item.get("kind","draw"))
        return data
    except Exception as e:
        raise HTTPException(422, detail=str(e))


def _element_code_kind(kind, data):
    """The sandbox entry-point kind for a library element."""
    return elements.CODE_KIND.get(kind, "draw")


def _validate_element(e):
    if e.get("kind") not in elements.KINDS:
        raise HTTPException(422, f"Unknown element kind: {e.get('kind')}")
    if len(str(e.get("name", ""))) < 1:
        raise HTTPException(422, "Element needs a name")
    # Snippets are reusable fragments and dialogue is structured data: no entry point required.
    if e.get("code") and e.get("kind") not in ("snippet", "dialogue"):
        try:
            program.check(e["code"], _element_code_kind(e["kind"], e))
        except Exception as ex:
            raise HTTPException(422, f"Element code: {ex}")
    return e


class JobReq(BaseModel):
    project: dict
    scene: str


class VersionReq(BaseModel):
    name: str


class PromptReq(BaseModel):
    project: dict
    scope: str
    instructions: str
    context: dict


@app.get("/api/integrations/skills")
def reference_skills():
    base = ROOT.parent / "motionVideo" / "references"
    catalog = []
    for name, folder in (("HyperFrames", base / "hyperframes/skills"),
                         ("Remotion", base / "remotion/packages/skills/skills")):
        for path in sorted(folder.glob("*/SKILL.md")):
            if not path.resolve().is_relative_to(folder.resolve()):
                continue
            content = path.read_text("utf-8", errors="replace")
            catalog.append(dict(id=f"{name}-{path.parent.name}",
                                name=path.parent.name.replace("-", " ").title(),
                                source=name, instructions=content))
    return catalog


@app.get("/api/health")
def health():
    try:
        from .renderer import available, voices

        return {"ffmpeg": available(), "voices": voices()}
    except Exception:
        return {"ffmpeg": False, "voices": []}


@app.get("/api/schema")
def schema():
    return Project.model_json_schema()


@app.post("/api/validate")
def valid(p: dict):
    p = validate(p)
    warnings = []
    if not p["scenes"]:
        warnings.append("Project has no scenes to render.")
    if p["width"] % 2 or p["height"] % 2:
        warnings.append(
            "Video dimensions are odd; H.264 output may require even dimensions."
        )
    sources = (
        [l["src"] for s in p["scenes"] for l in s["layers"]]
        + [a["src"] for a in p["audio"]]
        + [c["src"] for c in p["characters"]]
        + [s["background"] for s in p["scenes"] + p["styles"]]
    )
    for src in sources:
        if src.startswith("/"):
            folder = MEDIA if src.startswith("/media/") else ROOT / "web/public/art"
            if not (folder / Path(src).name).is_file():
                warnings.append(f"Missing media asset: {src}")
    if p["speech"] and not any(s["voice"] for s in p["scenes"]):
        warnings.append("Narration is on but the script is empty.")
    if any(not a["src"] and not a.get("code") and not a["muted"] for a in p["audio"]):
        warnings.append("Audio prompts without attached files are silent.")
    return {"warnings": list(dict.fromkeys(warnings))}


@app.get("/api/projects")
def projects():
    return store.rows("projects", "updated DESC")


@app.post("/api/projects")
def create(p: dict):
    p = validate(p)
    if store.get_project(p["id"]):
        raise HTTPException(
            409,
            "Project already exists. Choose a different ID or update the existing project.",
        )
    store.put_project(p)
    return p


@app.put("/api/projects/{pid}")
def update(pid: str, p: dict):
    p = validate(p)
    if p["id"] != pid:
        raise HTTPException(422, "Project id mismatch")
    store.put_project(p)
    return p


@app.get("/api/assets")
def assets():
    return [
        dict(a, missing=not (MEDIA / Path(a["src"]).name).is_file())
        for a in store.rows("assets")
    ]


@app.put("/api/assets")
def asset(a: dict):
    old = next((v for v in store.rows("assets") if v["src"] == a.get("src")), None)
    if not old:
        raise HTTPException(404, "Unknown asset")
    for key in ("name", "source", "license", "prompt"):
        if key in a:
            old[key] = str(a[key])[:8192]
    store.put_asset(old)
    return old


@app.post("/api/assets")
async def upload(file: UploadFile = File(...)):
    n = Path(file.filename or "").name
    ext = Path(n).suffix.lower()
    if not re.fullmatch(r"[A-Za-z0-9_. -]{1,140}", n) or Path(n).is_reserved():
        raise HTTPException(422, "Unsafe filename")
    kind = (
        "image"
        if ext in (".png", ".jpg", ".jpeg", ".webp")
        else "video"
        if ext in (".mp4", ".webm", ".mov")
        else "audio"
        if ext in (".mp3", ".wav", ".ogg", ".m4a")
        else ""
    )
    if not kind:
        raise HTTPException(422, "Unsupported asset type")
    dest = MEDIA / (
        Path(n).stem + "-" + uuid.uuid4().hex[:6] + ext if (MEDIA / n).exists() else n
    )
    size = 0
    try:
        with dest.open("xb") as stream:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > 512 * 1024**2:
                    raise HTTPException(413, "Files must be smaller than 512 MiB.")
                stream.write(chunk)
    except FileExistsError:
        raise HTTPException(409, "Please rename this file and retry.")
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    a = {
        "src": "/media/" + dest.name,
        "name": n,
        "kind": kind,
        "source": "Upload",
        "license": "",
        "prompt": "",
        "created": now(),
        "missing": False,
    }
    store.put_asset(a)
    return a


@app.get("/api/projects/{pid}/versions")
def versions(pid: str):
    with store.connect() as c:
        return [
            json.loads(x[0])
            for x in c.execute(
                "SELECT json FROM revisions WHERE project_id=? ORDER BY rowid DESC",
                (pid,),
            )
        ]


@app.post("/api/projects/{pid}/versions")
def version(pid: str, v: VersionReq):
    p = store.get_project(pid)
    if not p:
        raise HTTPException(404, "Project not found")
    r = {"id": uuid.uuid4().hex[:12], "name": v.name, "created": now(), "project": p}
    with store.connect() as c:
        c.execute("INSERT INTO revisions VALUES(?,?,?)", (r["id"], pid, store.dump(r)))
    return r


@app.get("/api/jobs")
def jobs():
    return store.rows("jobs")


_queue = queue.Queue()
_worker_started = False


def work(j):
    try:
        from .renderer import render

        dest = OUT / j["id"]
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "project.json").write_text(
            json.dumps(j["project"], indent=2, ensure_ascii=False), "utf-8"
        )
        j["status"] = "running"
        j["started"] = time.time()
        store.put_job(j)

        def cancelled():
            return (store.get_job(j["id"]) or {}).get("status") == "cancelled"

        def report(n, m):
            if cancelled():
                raise InterruptedError("Cancelled")
            with (dest / "render.log").open("a", encoding="utf-8") as log:
                print(now(), n, m, file=log)
            j.update(progress=int(n), message=str(m))
            elapsed = max(0.01, time.time() - j["started"])
            total = elapsed * 100 / max(1, int(n))
            j["eta"] = max(0, int(total - elapsed))
            store.put_job(j)

        render(j["project"], j["scene"], OUT / j["id"], report, cancelled)
        if cancelled():
            raise InterruptedError("Cancelled")
        j.update(
            status="done",
            progress=100,
            message="Complete",
            files=[x.name for x in dest.iterdir() if x.is_file()],
        )
    except Exception as e:
        if (store.get_job(j["id"]) or {}).get("status") != "cancelled":
            j.update(status="failed", message=str(e))
        else:
            j.update(status="cancelled", message="Cancelled")
    j["eta"] = 0
    store.put_job(j)


def _queue_loop():
    while True:
        j = _queue.get()
        try:
            current = store.get_job(j["id"])
            if current and current["status"] == "queued":
                work(current)
        finally:
            _queue.task_done()


@app.post("/api/jobs")
def queue(q: JobReq):
    p = validate(q.project)
    if q.scene and not any(s["id"] == q.scene for s in p["scenes"]):
        raise HTTPException(422, "Scene not found")
    j = {
        "id": uuid.uuid4().hex[:12],
        "project": p,
        "scene": q.scene,
        "status": "queued",
        "progress": 0,
        "message": "Queued",
        "created": now(),
        "eta": int(
            sum(s["duration"] for s in p["scenes"] if not q.scene or s["id"] == q.scene)
        ),
        "files": [],
    }
    store.put_job(j)
    _queue.put(j)
    return j


@app.post("/api/jobs/{jid}/cancel")
def cancel(jid: str):
    j = store.get_job(jid)
    if not j:
        raise HTTPException(404, "Job not found")
    if j["status"] in ("running", "queued"):
        j.update(status="cancelled", message="Cancelled", eta=0)
        store.put_job(j)
    return j


@app.get("/api/jobs/{jid}/files/{filename}")
def jobfile(jid: str, filename: str):
    if not SAFE.fullmatch(jid) or Path(filename).name != filename:
        raise HTTPException(400, "Invalid filename")
    f = OUT / jid / filename
    if not f.is_file():
        raise HTTPException(404, "File not found")
    return FileResponse(f)


@app.get("/api/legacy")
def legacy():
    folder = ROOT.parent / "motionVideo" / "MotionVideoStudio" / "saved"
    if not folder.exists():
        return []
    base = json.loads((ROOT / "api/example.json").read_text("utf8"))
    out = []
    for path in folder.glob("*.json"):
        if path.stem == "index" or not SAFE.fullmatch(path.stem):
            continue
        try:
            x = json.loads(path.read_text("utf-8-sig"))
            prompt = x.get("prompt", "")
            try:
                brief = json.loads(prompt)
            except (ValueError, TypeError):
                brief = {}
            sources = brief.get("scenes") if isinstance(brief, dict) else []
            sources = sources or [{"text": x.get("title", path.stem), "visual": prompt}]
            scenes = []
            for i, source in enumerate(sources):
                if not isinstance(source, dict):
                    source = {"text": str(source)}
                layer = dict(
                    base["scenes"][0]["layers"][1],
                    id=f"legacytext{i}",
                    text=source.get("text") or x["title"],
                    size=6,
                )
                note = source.get("visual") or prompt
                scenes.append(
                    dict(
                        base["scenes"][0],
                        id=f"legacy{i}",
                        name=layer["text"][:50],
                        duration=max(0.5, float(x.get("duration", 5)) / len(sources)),
                        layers=[layer],
                        voice=source.get("voice") or "",
                        caption=source.get("voice") or layer["text"],
                        prompt=note,
                    )
                )
            w = int(x.get("width", 1920))
            out.append(
                validate(
                    dict(
                        base,
                        id=path.stem,
                        name=x["title"],
                        tags=x.get("styles", []),
                        width=w,
                        height=2 * round(w * 9 / 32),
                        fps=int(x.get("fps", 30)),
                        scenes=scenes,
                        speech=bool(x.get("voice_enabled")),
                        voice=x.get("voice", ""),
                        captions=bool(x.get("captions")),
                        audio=[],
                    )
                )
            )
        except (ValueError, TypeError, KeyError, HTTPException):
            continue
    return out


@app.get("/api/legacy-jobs")
def legacy_jobs():
    base = ROOT.parent / "motionVideo" / "MotionVideoStudio" / "jobs"
    out = []
    if not base.is_dir():
        return out
    for d in sorted(base.iterdir(), key=lambda x: x.name, reverse=True):
        if not d.is_dir() or not SAFE.fullmatch(d.name):
            continue
        video = d / "out" / "final.mp4"
        log = d / "render.log"
        if not video.is_file():
            continue
        try:
            title = json.loads((d / "request.json").read_text("utf-8-sig")).get(
                "title", d.name
            )
        except (OSError, ValueError):
            title = d.name
        out.append(
            {
                "id": d.name,
                "title": title,
                "status": "done",
                "url": f"/api/legacy-jobs/{d.name}/files/final.mp4",
            }
        )
    return out


@app.get("/api/legacy-jobs/{jid}/files/{filename}")
def legacy_job_file(jid: str, filename: str):
    if not SAFE.fullmatch(jid) or filename != "final.mp4":
        raise HTTPException(400, "Invalid legacy render path")
    base = (ROOT.parent / "motionVideo" / "MotionVideoStudio" / "jobs").resolve()
    f = (base / jid / "out" / filename).resolve()
    if base not in f.parents or not f.is_file():
        raise HTTPException(404, "Legacy render not found")
    return FileResponse(f, media_type="video/mp4")


@app.post("/api/prompt")
def prompt(r: PromptReq):
    """Portable prompt builder (upgraded: routes to the normative prompt templates)."""
    project = r.project if isinstance(r.project, dict) else {}
    scope = str(r.scope or "")
    instructions = str(r.instructions or "")
    try:
        if scope.startswith("Whole video") or scope == "":
            text = elements.master_prompt(project, instructions)
        elif scope.startswith("Scene"):
            target = next((a for a in project.get("scenes", []) if ("Scene \u00b7 " + a.get("name", "")) in scope), None)
            if target:
                text = elements.scene_prompt(project, target, instructions)
            else:
                text = elements.master_prompt(project, instructions)
        else:
            # element-ish scope: locate the item in the project groups
            found, kind = None, "style"
            for g, k in (
                ("styles", "style"), ("characters", "character"), ("presets", None),
                ("audio", "sound"), ("templates", "scene"),
            ):
                for item in project.get(g, []):
                    if item.get("name") and (g + " \u00b7 " + item["name"]) in scope:
                        found, kind = item, (k or item.get("kind", "draw"))
                        break
                if found:
                    break
            if found is not None:
                kind = {"motion": "animation", "effect": "effect"}.get(kind, kind or "style")
                ctx = {}
                if isinstance(r.context, dict):
                    ctx = {a: b for a, b in r.context.items() if isinstance(b, (str, int, float, bool))}
                text = elements.build_prompt(
                    kind if kind in elements.KINDS else "style",
                    action="revise" if found.get("code") else "create",
                    instructions=instructions,
                    data={k: v for k, v in found.items() if isinstance(v, (str, int, float, bool))},
                    code=found.get("code", ""),
                    context={"project": project.get("name")} | ctx,
                )
            else:
                text = f"{scope} for {project.get('name', 'Untitled')}: {instructions}\nContext: {json.dumps(r.context)}"
        return {"prompt": text}
    except Exception as e:
        return {"prompt": f"{scope} for {project.get('name', 'Untitled')}: {instructions}\nContext: {json.dumps(r.context)}\n(Error building structured prompt: {e})"}


# --- Projects: single fetch (CLI / agents) --------------------------------


@app.get("/api/projects/{pid}")
def one_project(pid: str):
    p = store.get_project(pid)
    if not p:
        raise HTTPException(404, "Project not found")
    return p


# --- Library elements (studio-prompt.md sections 4-5) ----------------------


class ElementIn(BaseModel):
    kind: str
    name: str
    tags: list[str] = []
    description: str = ""
    prompt: str = ""
    code: str = ""
    data: dict = {}
    origin: str = "user"
    source: str = ""
    id: str | None = None


class ElementUpdate(BaseModel):
    name: str | None = None
    tags: list[str] | None = None
    description: str | None = None
    prompt: str | None = None
    code: str | None = None
    data: dict | None = None
    source: str | None = None


class VersionLabel(BaseModel):
    name: str = ""


def _snapshot(e):
    """A durable version record for the current element state."""
    return {
        "id": uuid.uuid4().hex[:12],
        "name": e.get("name", ""),
        "created": now(),
        "version": e.get("version", 1),
        "prompt": e.get("prompt", ""),
        "code": e.get("code", ""),
        "data": e.get("data", {}),
        "tags": e.get("tags", []),
        "description": e.get("description", ""),
    }


@app.get("/api/elements")
def list_elements(kind: str = ""):
    out = store.list_elements(kind or None)
    return out


@app.get("/api/elements/reference/{kind}")
def element_reference(kind: str):
    if kind not in elements.KINDS:
        raise HTTPException(404, "Unknown kind")
    # Prefer a built-in asset as the reference example; fall back to the template.
    builtin = next((a for a in store.list_elements(kind) if a.get("origin") == "builtin" and a.get("code")), None)
    ref = elements.reference_for(kind)
    if builtin:
        ref = {"kind": kind, "prompt": builtin["prompt"], "code": builtin["code"], "source": "builtin:" + builtin["name"]}
    return ref


@app.post("/api/elements")
def create_element(e: ElementIn):
    doc = elements.element(
        e.kind, e.name, code=e.code, prompt=e.prompt, data=e.data,
        tags=e.tags, description=e.description,
        origin=e.origin if e.origin in ("builtin", "user") else "user", source=e.source,
    )
    doc["id"] = e.id or uuid.uuid4().hex[:12]
    _validate_element(doc)
    if store.get_element(doc["id"]):
        raise HTTPException(409, "Element id already exists")
    store.put_element(doc)
    return doc


@app.get("/api/elements/{id}")
def get_element(id: str):
    e = store.get_element(id)
    if not e:
        raise HTTPException(404, "Element not found")
    return {"element": e, "versions": store.element_versions(id)}


@app.put("/api/elements/{id}")
def update_element(id: str, u: ElementUpdate):
    e = store.get_element(id)
    if not e:
        raise HTTPException(404, "Element not found")
    before = (e.get("code", ""), e.get("prompt", ""), e.get("data", {}))
    for k, v in u.model_dump(exclude_none=True).items():
        e[k] = v
    _validate_element(e)
    after = (e.get("code", ""), e.get("prompt", ""), e.get("data", {}))
    if before != after:  # editing + saving produces a new version (REQ ELEM-2/ELEM-6)
        store.put_element_version(id, _snapshot(e))
        e["version"] = int(e.get("version", 1)) + 1
        e["updated"] = now()
    store.put_element(e)
    return e


@app.delete("/api/elements/{id}")
def delete_element(id: str):
    if not store.get_element(id):
        raise HTTPException(404, "Element not found")
    store.delete_element(id)
    return {"deleted": id}


@app.get("/api/elements/{id}/versions")
def element_versions_list(id: str):
    if not store.get_element(id):
        raise HTTPException(404, "Element not found")
    return store.element_versions(id)


@app.post("/api/elements/{id}/versions")
def save_version(id: str, v: VersionLabel):
    e = store.get_element(id)
    if not e:
        raise HTTPException(404, "Element not found")
    snap = _snapshot(e)
    snap["name"] = v.name or snap["name"]
    store.put_element_version(id, snap)
    return snap


@app.post("/api/elements/{id}/versions/{vid}/restore")
def restore_version(id: str, vid: str):
    e = store.get_element(id)
    if not e:
        raise HTTPException(404, "Element not found")
    snap = next((a for a in store.element_versions(id) if a["id"] == vid), None)
    if not snap:
        raise HTTPException(404, "Version not found")
    store.put_element_version(id, _snapshot(e))  # keep the pre-restore state
    e.update({k: snap[k] for k in ("name", "prompt", "code", "data", "tags", "description")})
    e["version"] = int(e.get("version", 1)) + 1
    e["updated"] = now()
    _validate_element(e)
    store.put_element(e)
    return e


class ElementPreview(BaseModel):
    code: str
    kind: str  # draw | motion | audio or element kind
    duration: float = Field(gt=0, le=3600, default=6)
    times: list[float] = Field(min_length=1, max_length=100, default=[0, 1, 2])
    scene: dict = {}


@app.post("/api/elements/preview")
def element_preview(r: ElementPreview):
    kind = elements.CODE_KIND.get(r.kind, r.kind)
    if kind not in ("draw", "motion", "audio"):
        kind = "draw"
    item = dict(code=r.code, kind=kind, duration=r.duration, delay=0, loop=False)
    data = dict(
        programs={"base": item},
        scene=dict(name="Preview", duration=r.duration, index=0, total=1,
                   style="", voice="", caption="", prompt="", dialogue=[], **(r.scene or {})),
        offset=0, times=r.times,
    )
    try:
        rows = program.run(data)
        return {"rows": rows, "times": r.times}
    except Exception as e:
        raise HTTPException(422, str(e))


# --- Prompt system (studio-prompt.md section 7) ---------------------------


class ElementPromptReq(BaseModel):
    kind: str
    action: str = "create"
    instructions: str = ""
    elementId: str = ""
    data: dict = {}
    code: str = ""
    context: dict = {}


@app.post("/api/prompts/element")
def element_prompt(r: ElementPromptReq):
    kind = r.kind if r.kind in elements.KINDS else "style"
    code, data, name = r.code, r.data, ""
    if r.elementId:
        e = store.get_element(r.elementId)
        if e:
            code = e.get("code", "")
            data = e.get("data", {})
            name = e.get("name", "")
            if not r.code and code:
                pass
    return {
        "prompt": elements.build_prompt(
            kind, action=r.action, instructions=r.instructions,
            data=data, code=code, context=r.context, element_name=name,
        )
    }


class ScenePromptReq(BaseModel):
    project: dict
    scene: str
    instructions: str = ""


@app.post("/api/prompts/scene")
def scene_prompt_api(r: ScenePromptReq):
    target = next((a for a in r.project.get("scenes", []) if a.get("id") == r.scene), None)
    if not target:
        raise HTTPException(422, "Unknown scene")
    return {"prompt": elements.scene_prompt(r.project, target, r.instructions)}


class MasterPromptReq(BaseModel):
    project: dict
    instructions: str = ""


@app.post("/api/prompts/master")
def master_prompt_api(r: MasterPromptReq):
    return {"prompt": elements.master_prompt(r.project, r.instructions)}


class DialoguePromptReq(BaseModel):
    project: dict
    scene: str
    instructions: str = ""


@app.post("/api/prompts/dialogue")
def dialogue_prompt_api(r: DialoguePromptReq):
    target = next((a for a in r.project.get("scenes", []) if a.get("id") == r.scene), None)
    if not target:
        raise HTTPException(422, "Unknown scene")
    return {"prompt": elements.dialogue_prompt(r.project, target, r.instructions)}


# --- Palette generator (Phase 1) --------------------------------------------


class PaletteReq(BaseModel):
    mode: str  # mood | style
    text: str = ""
    seed: int | None = None
    style: dict = {}


@app.post("/api/palettes/generate")
def palette_generate(r: PaletteReq):
    if r.mode == "style":
        return elements.palette_from_style(r.style or {})
    if r.mode == "mood":
        if not r.text:
            raise HTTPException(422, "Describe a mood to generate from")
        return elements.palette_from_mood(r.text, r.seed)
    raise HTTPException(422, "mode must be mood or style")


@app.post("/api/palettes/from-image")
async def palette_from_image(file: UploadFile = File(...)):
    data = await file.read()
    if len(data) > 32 * 1024 * 1024:
        raise HTTPException(413, "Image must be smaller than 32 MiB.")
    try:
        return elements.palette_from_image(data)
    except Exception as e:
        raise HTTPException(422, str(e))


_RIG_IMAGE = re.compile(r'"(/(?:art|media)/[A-Za-z0-9_. -]{1,160})"')


def _rig_images(code):
    if not code.startswith("# MotionStudio rig "):
        return set()
    return {src for src in _RIG_IMAGE.findall(code) if Path(src).suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")}


def _remap_rig(code, mapping):
    if not code.startswith("# MotionStudio rig "):
        return code
    return _RIG_IMAGE.sub(lambda m: json.dumps(mapping.get(m[1], m[1])), code)


@app.get("/api/projects/{pid}/bundle")
def export_bundle(pid: str):
    p = store.get_project(pid)
    if not p:
        raise HTTPException(404, "Project not found")
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("project.json", store.dump(p))
        sources = {
            a["background"] for a in p["styles"] if a["background"].startswith("/")
        }
        for s in p["scenes"] + p["templates"]:
            if s["background"].startswith("/"):
                sources.add(s["background"])
            sources.update(d["audio"] for d in s.get("dialogue", []) if d.get("audio"))
            for l in s["layers"]:
                sources.update(_rig_images(l.get("code", "")))
                if l["src"]:
                    sources.add(l["src"])
        for l in p["characters"]:
            sources.update(_rig_images(l.get("code", "")))
            if l["src"]:
                sources.add(l["src"])
        for a in p["audio"]:
            if a["src"]:
                sources.add(a["src"])
        for src in p.get("plan", {}).get("refs", []):
            if src.startswith(("/art/", "/media/")) and _safe_src(src):
                sources.add(src)
        z.writestr(
            "metadata.json",
            store.dump([a for a in store.rows("assets") if a["src"] in sources]),
        )
        for src in sorted(sources):
            path = (
                (ROOT / "web" / "public" / "art" / Path(src).name)
                if src.startswith("/art/")
                else MEDIA / Path(src).name
            )
            if path.is_file():
                z.write(path, "assets" + src)
    return StreamingResponse(
        io.BytesIO(b.getvalue()),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{pid}.zip"'},
    )


@app.post("/api/bundle")
async def import_bundle(file: UploadFile = File(...)):
    try:
        with zipfile.ZipFile(file.file) as z:
            if (
                sum(f.file_size for f in z.infolist()) > 1024**3
                or len(z.infolist()) > 2048
            ):
                raise ValueError("Bundle exceeds the 1 GiB or 2048 file limit")
            p = validate(json.loads(z.read("project.json")))
            metadata = (
                {x["src"]: x for x in json.loads(z.read("metadata.json"))}
                if "metadata.json" in z.namelist()
                else {}
            )
            mapping = {}
            for n in z.namelist():
                if n in ("project.json", "metadata.json"):
                    continue
                match = re.fullmatch(r"assets/(art|media)/([A-Za-z0-9_. -]{1,160})", n)
                if not match:
                    raise ValueError("Invalid bundle path")
                kind, name = match.groups()
                ext = Path(name).suffix.lower()
                if (
                    ext
                    not in (
                        ".png",
                        ".jpg",
                        ".jpeg",
                        ".webp",
                        ".mp4",
                        ".webm",
                        ".mov",
                        ".mp3",
                        ".wav",
                        ".ogg",
                        ".m4a",
                    )
                    or Path(name).is_reserved()
                ):
                    raise ValueError("Unsupported media in bundle")
                original = "/" + kind + "/" + name
                existing = (ROOT / "web/public/art" if kind == "art" else MEDIA) / name
                if (
                    existing.is_file()
                    and existing.stat().st_size == z.getinfo(n).file_size
                ):
                    with existing.open("rb") as src, z.open(n) as other:
                        if all(
                            chunk == other.read(len(chunk))
                            for chunk in iter(lambda: src.read(1024 * 1024), b"")
                        ):
                            continue
                dest = MEDIA / (uuid.uuid4().hex + ext)
                import shutil

                with z.open(n) as src, dest.open("xb") as dst:
                    shutil.copyfileobj(src, dst)
                mapping[original] = "/media/" + dest.name
                meta = metadata.get(original, {})
                store.put_asset(
                    dict(
                        src=mapping[original],
                        name=str(meta.get("name", name)),
                        kind="image"
                        if ext in (".png", ".jpg", ".jpeg", ".webp")
                        else "video"
                        if ext in (".mp4", ".webm", ".mov")
                        else "audio",
                        source=str(meta.get("source", "Bundle")),
                        license=str(meta.get("license", "")),
                        prompt=str(meta.get("prompt", "")),
                        created=now(),
                        missing=False,
                    )
                )

            def remap(data):
                if isinstance(data, list):
                    return [remap(x) for x in data]
                if isinstance(data, dict):
                    return {
                        k: _remap_rig(v, mapping) if k == "code" and isinstance(v, str)
                        else [mapping.get(ref, ref) for ref in v] if k == "refs" and isinstance(v, list)
                        else mapping.get(v, v)
                        if k in ("src", "background", "audio", "audioRef", "origin") and isinstance(v, str)
                        else remap(v)
                        for k, v in data.items()
                    }
                return data

            p = remap(p)
            if store.get_project(p["id"]):
                p["id"] = uuid.uuid4().hex[:12]
        store.put_project(validate(p))
        return p
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(422, str(e))



class Frames(BaseModel):
    project:dict
    scene:str
    times:list[float]=Field(min_length=1,max_length=100)

@app.post("/api/frames")
def frames(req:Frames):
    p=validate(req.project)
    target=next((a for a in p["scenes"] if a["id"]==req.scene),None)
    if not target:raise HTTPException(422,"Unknown scene")
    try:return program.run(dict(program.plan(p,target),times=req.times))
    except Exception as e:raise HTTPException(422,str(e))

@app.post("/api/score")
def score(cue:Cue):
    from .score import synth
    try:return Response(synth(cue.model_dump()),media_type="audio/wav")
    except Exception as e:raise HTTPException(422,str(e))

@app.get("/api/example-code")
def code_example():
    return json.loads((ROOT/'examples/ams.json').read_text(encoding='utf8'))

@app.on_event("startup")
def seed():
    global _worker_started
    # Interrupted renders are not resumed; mark their durable records failed on restart.
    for j in store.rows("jobs"):
        if j.get("status") in ("queued", "running"):
            j.update(
                status="failed",
                message="Server restarted before render completed",
                eta=0,
            )
            store.put_job(j)
    if not _worker_started:
        threading.Thread(target=_queue_loop, daemon=True).start()
        _worker_started = True
    planning.start_scheduler()
    f = ROOT / "api/example.json"
    if not store.rows("projects") and f.exists():
        store.put_project(validate(json.loads(f.read_text("utf8"))))
    try:
        from . import builtin

        builtin.seed()  # built-in starter assets (Phase 2)
    except Exception:
        pass


for route, path in (("/art", ROOT / "web/public/art"), ("/media", MEDIA)):
    if path.is_dir():
        app.mount(route, StaticFiles(directory=path), name=route[1:])
if (ROOT / "web/dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True), name="web")


