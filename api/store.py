from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DB = DATA / "motionstudio.sqlite3"
DATA.mkdir(exist_ok=True)

SCHEMA_VERSION = 2


def chat_directory():
    folder = DATA / "chats"
    folder.mkdir(parents=True, exist_ok=True)
    return folder

TABLES = """
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, json TEXT NOT NULL, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS assets(src TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS revisions(id TEXT PRIMARY KEY, project_id TEXT NOT NULL, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS jobs_created ON jobs(id);
CREATE TABLE IF NOT EXISTS elements(id TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS element_versions(id TEXT PRIMARY KEY, element_id TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS element_versions_element ON element_versions(element_id);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

# ADD-9: versioned migration registry. Each migration runs once, inside a
# transaction, when the stored schema version is below its number.
MIGRATIONS: dict[int, callable] = {}


def _migrate(c: sqlite3.Connection) -> None:
    c.execute("CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    row = c.execute("SELECT value FROM meta WHERE key='schema'").fetchone()
    version = int(row[0]) if row else 1
    for step in range(version, SCHEMA_VERSION):
        fn = MIGRATIONS.get(step + 1)
        if fn:
            fn(c)
        version = step + 1
        c.execute(
            "INSERT INTO meta(key,value) VALUES('schema',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (str(version),),
        )
    if version < SCHEMA_VERSION:
        c.execute(
            "INSERT INTO meta(key,value) VALUES('schema',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (str(SCHEMA_VERSION),),
        )
    # Migration 1 -> 2: backfill the mode field on existing projects.
    if version <= 2:
        for row in c.execute("SELECT id, json FROM projects").fetchall():
            try:
                doc = json.loads(row[1])
            except Exception:
                continue
            changed = False
            if "mode" not in doc:
                doc["mode"] = "mixed"
                changed = True
            for scene in doc.get("scenes", []):
                if "dialogue" not in scene:
                    scene["dialogue"] = []
                    changed = True
                if "styles" not in scene:
                    scene["styles"] = []
                    changed = True
            if changed:
                c.execute(
                    "UPDATE projects SET json=? WHERE id=?",
                    (dump(doc), row[0]),
                )


@contextmanager
def connect():
    c = sqlite3.connect(DB, timeout=30)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript(TABLES)
    try:
        _migrate(c)
        yield c
        c.commit()
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()


def dump(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def rows(table, order="rowid"):
    with connect() as c:
        return [
            json.loads(r[0])
            for r in c.execute(f"SELECT json FROM {table} ORDER BY {order}")
        ]


def put_project(p):
    with connect() as c:
        c.execute(
            "INSERT INTO projects(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json,updated=CURRENT_TIMESTAMP",
            (p["id"], dump(p)),
        )


def get_project(i):
    with connect() as c:
        r = c.execute("SELECT json FROM projects WHERE id=?", (i,)).fetchone()
    return json.loads(r[0]) if r else None


def put_asset(a):
    with connect() as c:
        c.execute(
            "INSERT INTO assets(src,json) VALUES(?,?) ON CONFLICT(src) DO UPDATE SET json=excluded.json",
            (a["src"], dump(a)),
        )


def put_job(j):
    with connect() as c:
        c.execute(
            "INSERT INTO jobs(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
            (j["id"], dump(j)),
        )


def get_job(i):
    with connect() as c:
        r = c.execute("SELECT json FROM jobs WHERE id=?", (i,)).fetchone()
    return json.loads(r[0]) if r else None


# --- Library elements -----------------------------------------------------


def _library_item(raw):
    """Present original bundled characters in their rest pose on new placements."""
    item = json.loads(raw)
    if (item.get("kind") == "character" and item.get("origin") == "builtin"
            and item.get("version", 1) == 1 and "# Entrance rises from the left" in item.get("code", "")):
        from .characters_builtin import MALE, FEMALE, FICTIONAL, CREATURES, character_program
        spec = next((s for s in MALE + FEMALE + FICTIONAL + CREATURES if s["name"] == item["name"]), None)
        if spec:
            item["code"] = character_program(spec)[0]
    return item


def list_elements(kind=None):
    with connect() as c:
        if kind:
            rows = c.execute("SELECT json FROM elements ORDER BY rowid").fetchall()
            out = []
            for r in rows:
                doc = _library_item(r[0])
                if doc.get("kind") == kind:
                    out.append(doc)
            return out
        return [_library_item(r[0]) for r in c.execute("SELECT json FROM elements ORDER BY rowid")]


def get_element(i):
    with connect() as c:
        r = c.execute("SELECT json FROM elements WHERE id=?", (i,)).fetchone()
    return _library_item(r[0]) if r else None


def put_element(e):
    with connect() as c:
        c.execute(
            "INSERT INTO elements(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
            (e["id"], dump(e)),
        )


def delete_element(i):
    with connect() as c:
        c.execute("DELETE FROM elements WHERE id=?", (i,))
        c.execute("DELETE FROM element_versions WHERE element_id=?", (i,))


def put_element_version(element_id, v):
    with connect() as c:
        c.execute(
            "INSERT INTO element_versions(id,element_id,json) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
            (v["id"], element_id, dump(v)),
        )


def element_versions(element_id):
    with connect() as c:
        rows = c.execute(
            "SELECT json FROM element_versions WHERE element_id=? ORDER BY rowid",
            (element_id,),
        ).fetchall()
    return [json.loads(r[0]) for r in rows]


def delete_element_version(v_id):
    with connect() as c:
        c.execute("DELETE FROM element_versions WHERE id=?", (v_id,))


# --- App-level settings (AI providers, tools, paths) ----------------------


def get_setting(key, default=None):
    with connect() as c:
        r = c.execute("SELECT json FROM settings WHERE key=?", (key,)).fetchone()
    return json.loads(r[0]) if r else default


def put_setting(key, value):
    with connect() as c:
        c.execute(
            "INSERT INTO settings(key,json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json",
            (key, dump(value)),
        )
