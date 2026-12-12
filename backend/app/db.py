"""Our own storage: consent + audit only. Ministry data is never persisted."""
import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS consents(
  id TEXT PRIMARY KEY, person_id TEXT NOT NULL, mode TEXT NOT NULL,
  purpose TEXT NOT NULL, fields TEXT NOT NULL,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT);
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


def create_consent(person_id: str, mode: str, purpose: str, fields: list[str], days: int) -> str:
    cid = "CONSENT-" + uuid.uuid4().hex[:8].upper()
    exp = (datetime.now(timezone.utc).astimezone() + timedelta(days=days)).isoformat(timespec="seconds")
    with tx() as c:
        c.execute("INSERT INTO consents VALUES (?,?,?,?,?,?,?,NULL)",
                  (cid, person_id, mode, purpose, json.dumps(sorted(set(fields))), now_iso(), exp))
    return cid


def active_consents(person_id: str) -> list[dict]:
    with tx() as c:
        rows = c.execute(
            "SELECT * FROM consents WHERE person_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC",
            (person_id, now_iso())).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["fields"] = json.loads(d["fields"])
        out.append(d)
    return out


def consenting_people() -> list[str]:
    with tx() as c:
        rows = c.execute("SELECT DISTINCT person_id FROM consents WHERE revoked_at IS NULL AND expires_at>?",
                         (now_iso(),)).fetchall()
    return [r["person_id"] for r in rows]


def revoke(person_id: str) -> None:
    with tx() as c:
        c.execute("UPDATE consents SET revoked_at=? WHERE person_id=? AND revoked_at IS NULL", (now_iso(), person_id))


def log_access(person_id, request_id, actor, purpose, consent_id, owner, route, decision) -> None:
    with tx() as c:
        c.execute("INSERT INTO audit(ts,request_id,person_id,actor,purpose,consent_id,owner,route,decision) VALUES (?,?,?,?,?,?,?,?,?)",
                  (now_iso(), request_id, person_id, actor, purpose, consent_id, owner, route, decision))


def audit_view(person_id: str) -> dict:
    with tx() as c:
        rows = c.execute("SELECT * FROM audit WHERE person_id=? ORDER BY id DESC LIMIT 400", (person_id,)).fetchall()
        cons = [dict(r) for r in c.execute("SELECT * FROM consents WHERE person_id=? ORDER BY created_at DESC LIMIT 20", (person_id,))]
    groups: dict[str, dict] = {}
    order: list[str] = []
    for r in rows:
        g = groups.get(r["request_id"])
        if not g:
            g = groups[r["request_id"]] = {"ts": r["ts"], "actor": r["actor"], "purpose": r["purpose"],
                                           "consent_id": r["consent_id"], "owners": [], "decision": r["decision"], "calls": 0}
            order.append(r["request_id"])
        g["calls"] += 1
        if r["owner"] and r["owner"] not in g["owners"]:
            g["owners"].append(r["owner"])
    now = now_iso()
    for x in cons:
        x["fields"] = json.loads(x["fields"])
        x["active"] = x["revoked_at"] is None and x["expires_at"] > now
    return {"entries": [groups[k] for k in order[:40]], "consents": cons}
