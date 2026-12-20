from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DB = DATA / "motionstudio.sqlite3"
DATA.mkdir(exist_ok=True)


@contextmanager
def connect():
    c = sqlite3.connect(DB, timeout=30)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript("""CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, json TEXT NOT NULL, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS assets(src TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS revisions(id TEXT PRIMARY KEY, project_id TEXT NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS jobs_created ON jobs(id);""")
    try:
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
