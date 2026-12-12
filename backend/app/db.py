"""Our own storage: consent + audit only. Ministry data is never persisted."""
import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS qr_tokens(
  token TEXT PRIMARY KEY, person_id TEXT NOT NULL, expires_at REAL NOT NULL, bound_to TEXT);
CREATE TABLE IF NOT EXISTS grants(
  id TEXT PRIMARY KEY, person_id TEXT NOT NULL, grantee TEXT NOT NULL,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, ended_at TEXT);
CREATE INDEX IF NOT EXISTS grants_by_person ON grants(person_id, created_at);
CREATE TABLE IF NOT EXISTS institutions(
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, ministry TEXT NOT NULL, name_en TEXT NOT NULL, name_kh TEXT NOT NULL,
  area_en TEXT NOT NULL DEFAULT '', area_kh TEXT NOT NULL DEFAULT '', salt BLOB NOT NULL, pass_hash BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, request_id TEXT NOT NULL,
  person_id TEXT NOT NULL, actor TEXT NOT NULL, purpose TEXT NOT NULL,
  consent_id TEXT, owner TEXT, route TEXT, decision TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS audit_person ON audit(person_id, id);
"""


def _cols(c, table: str) -> set[str]:
    return {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}


def _migrate(c) -> None:
    """Bring a database created by an earlier version up to the current shape (CREATE TABLE IF NOT EXISTS keeps old shapes)."""
    g = _cols(c, "grants")
    if g and "ended_at" not in g:                      # v3 grants (per-field, revoked_at) -> keep it aside, start clean
        c.execute("ALTER TABLE grants RENAME TO grants_legacy")
    q = _cols(c, "qr_tokens")
    if q and "bound_to" not in q:
        c.execute("ALTER TABLE qr_tokens ADD COLUMN bound_to TEXT")


@contextmanager
def tx():
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(settings.db_path, timeout=10)
    c.row_factory = sqlite3.Row
    try:
        _migrate(c)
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


# ---------------------------------------------------------------- rotating QR: a short-lived token the citizen shows
QR_TTL = 75           # seconds a QR token stays valid (the app refreshes it every ~25 s)
VISIT_MINUTES = 10    # how long an institution may see its slice after a scan (the "lifeline")


def issue_qr(person_id: str) -> str:
    import time
    from .security import new_token
    tok = new_token()
    with tx() as c:
        c.execute("DELETE FROM qr_tokens WHERE expires_at < ?", (time.time(),))
        c.execute("INSERT INTO qr_tokens(token, person_id, expires_at) VALUES (?,?,?)", (tok, person_id, time.time() + QR_TTL))
    return tok


def resolve_qr(token: str) -> str | None:
    import time
    with tx() as c:
        r = c.execute("SELECT person_id FROM qr_tokens WHERE token=? AND expires_at>=?", (token, time.time())).fetchone()
    return r["person_id"] if r else None


def bind_qr(token: str, inst_id: str) -> bool:
    """The first institution to scan a QR owns it; another institution cannot use the same code."""
    with tx() as c:
        c.execute("UPDATE qr_tokens SET bound_to=? WHERE token=? AND bound_to IS NULL", (inst_id, token))
        r = c.execute("SELECT bound_to FROM qr_tokens WHERE token=?", (token,)).fetchone()
    return bool(r) and r["bound_to"] == inst_id


# ---------------------------------------------------------------- visit grants: what a scan opens, for a short window
def _grant(r) -> dict:
    d = dict(r)
    d["active"] = d["ended_at"] is None and d["expires_at"] > now_iso()
    return d


def open_grant(person_id: str, inst_id: str) -> dict:
    """A scan opens (or re-uses) one visit window for this person + institution."""
    with tx() as c:
        r = c.execute("SELECT * FROM grants WHERE person_id=? AND grantee=? AND ended_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 1",
                      (person_id, inst_id, now_iso())).fetchone()
        if r:
            return _grant(r)
        gid = "VISIT-" + uuid.uuid4().hex[:8].upper()
        exp = (datetime.now(timezone.utc).astimezone() + timedelta(minutes=VISIT_MINUTES)).isoformat(timespec="seconds")
        c.execute("INSERT INTO grants VALUES (?,?,?,?,?,NULL)", (gid, person_id, inst_id, now_iso(), exp))
        r = c.execute("SELECT * FROM grants WHERE id=?", (gid,)).fetchone()
    return _grant(r)


def get_grant(gid: str) -> dict | None:
    with tx() as c:
        r = c.execute("SELECT * FROM grants WHERE id=?", (gid,)).fetchone()
    return _grant(r) if r else None


def grants_for(person_id: str) -> list[dict]:
    with tx() as c:
        rows = c.execute("SELECT * FROM grants WHERE person_id=? ORDER BY created_at DESC LIMIT 30", (person_id,)).fetchall()
    return [_grant(r) for r in rows]


def end_grants(person_id: str) -> None:
    """End every open visit AND kill the person's outstanding QR codes, so nobody can re-open access with an old code."""
    with tx() as c:
        c.execute("UPDATE grants SET ended_at=? WHERE person_id=? AND ended_at IS NULL", (now_iso(), person_id))
        c.execute("UPDATE qr_tokens SET expires_at=0 WHERE person_id=?", (person_id,))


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
