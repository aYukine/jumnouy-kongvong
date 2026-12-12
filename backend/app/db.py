"""Our own storage: consent + audit only. Ministry data is never persisted."""
import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS shares(
  id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, person_id TEXT NOT NULL, items TEXT NOT NULL,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, ended_at TEXT, bound_to TEXT);
CREATE INDEX IF NOT EXISTS shares_person ON shares(person_id, created_at);
CREATE TABLE IF NOT EXISTS institutions(
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, ministry TEXT NOT NULL, name_en TEXT NOT NULL, name_kh TEXT NOT NULL,
  area_en TEXT NOT NULL DEFAULT '', area_kh TEXT NOT NULL DEFAULT '', salt BLOB NOT NULL, pass_hash BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, request_id TEXT NOT NULL,
  person_id TEXT NOT NULL, actor TEXT NOT NULL, purpose TEXT NOT NULL,
  consent_id TEXT, owner TEXT, route TEXT, decision TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS audit_person ON audit(person_id, id);
"""


@contextmanager
def tx():
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(settings.db_path, timeout=10)
    c.row_factory = sqlite3.Row
    try:
        c.executescript(SCHEMA)
        yield c
        c.commit()
    finally:
        c.close()


def init() -> None:
    with tx():
        pass


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


# ---------------------------------------------------------------- institutions (seeded)
def upsert_institution(r: dict) -> None:
    with tx() as c:
        c.execute("""INSERT INTO institutions(id,kind,ministry,name_en,name_kh,area_en,area_kh,salt,pass_hash)
                     VALUES(:id,:kind,:ministry,:name_en,:name_kh,:area_en,:area_kh,:salt,:pass_hash)
                     ON CONFLICT(id) DO UPDATE SET kind=:kind,ministry=:ministry,name_en=:name_en,name_kh=:name_kh,
                       area_en=:area_en,area_kh=:area_kh,salt=:salt,pass_hash=:pass_hash""", r)


def get_institution(inst_id: str) -> dict | None:
    with tx() as c:
        r = c.execute("SELECT * FROM institutions WHERE id=?", (inst_id,)).fetchone()
    return dict(r) if r else None


def list_institutions() -> list[dict]:
    with tx() as c:
        return [dict(r) for r in c.execute("SELECT * FROM institutions ORDER BY kind, id")]


# ---------------------------------------------------------------- shares: the citizen picks WHAT to show, gets a QR for exactly that
ITEMS = ("IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE", "shock", "identity", "payment")


def _share(r) -> dict:
    d = dict(r)
    d["items"] = json.loads(d["items"])
    d["active"] = d["ended_at"] is None and d["expires_at"] > now_iso()
    return d


def create_share(person_id: str, items: list[str], minutes: int) -> dict:
    sid = "SHARE-" + uuid.uuid4().hex[:8].upper()
    from .security import new_token
    exp = (datetime.now(timezone.utc).astimezone() + timedelta(minutes=minutes)).isoformat(timespec="seconds")
    with tx() as c:
        c.execute("INSERT INTO shares VALUES (?,?,?,?,?,?,NULL,NULL)", (sid, new_token(), person_id, json.dumps(sorted(set(items))), now_iso(), exp))
        r = c.execute("SELECT * FROM shares WHERE id=?", (sid,)).fetchone()
    return _share(r)


def share_by_token(token: str) -> dict | None:
    with tx() as c:
        r = c.execute("SELECT * FROM shares WHERE token=?", (token,)).fetchone()
    return _share(r) if r else None


def get_share(sid: str) -> dict | None:
    with tx() as c:
        r = c.execute("SELECT * FROM shares WHERE id=?", (sid,)).fetchone()
    return _share(r) if r else None


def bind_share(sid: str, inst_id: str) -> bool:
    """The first institution to scan a QR owns it; nobody else can use it. True if `inst_id` may use it."""
    with tx() as c:
        c.execute("UPDATE shares SET bound_to=? WHERE id=? AND bound_to IS NULL", (inst_id, sid))
        r = c.execute("SELECT bound_to FROM shares WHERE id=?", (sid,)).fetchone()
    return bool(r) and r["bound_to"] == inst_id


def shares_for(person_id: str) -> list[dict]:
    with tx() as c:
        rows = c.execute("SELECT * FROM shares WHERE person_id=? ORDER BY created_at DESC LIMIT 30", (person_id,)).fetchall()
    return [_share(r) for r in rows]


def end_share(person_id: str, sid: str | None = None) -> None:
    with tx() as c:
        if sid:
            c.execute("UPDATE shares SET ended_at=? WHERE person_id=? AND id=? AND ended_at IS NULL", (now_iso(), person_id, sid))
        else:
            c.execute("UPDATE shares SET ended_at=? WHERE person_id=? AND ended_at IS NULL", (now_iso(), person_id))


def log_access(person_id, request_id, actor, purpose, consent_id, owner, route, decision) -> None:
    with tx() as c:
        c.execute("INSERT INTO audit(ts,request_id,person_id,actor,purpose,consent_id,owner,route,decision) VALUES (?,?,?,?,?,?,?,?,?)",
                  (now_iso(), request_id, person_id, actor, purpose, consent_id, owner, route, decision))


def audit_view(person_id: str) -> list[dict]:
    """Who accessed this person's data, one entry per scan (self-views are not logged)."""
    with tx() as c:
        rows = c.execute("SELECT * FROM audit WHERE person_id=? ORDER BY id DESC LIMIT 400", (person_id,)).fetchall()
    groups: dict[str, dict] = {}
    order: list[str] = []
    for r in rows:
        g = groups.get(r["request_id"])
        if not g:
            g = groups[r["request_id"]] = {"ts": r["ts"], "actor": r["actor"], "purpose": r["purpose"], "grant_id": r["consent_id"],
                                           "owners": [], "decision": r["decision"], "calls": 0}
            order.append(r["request_id"])
        g["calls"] += 1
        if r["owner"] and r["owner"] not in g["owners"]:
            g["owners"].append(r["owner"])
    return [groups[k] for k in order[:40]]
