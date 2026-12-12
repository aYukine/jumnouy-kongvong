#!/usr/bin/env python3
"""Chhat backend: consent-gated mediator in front of the CamDX sandbox API.

- Token stays here (read from ../.env, never sent to the browser).
- Ministry calls go through the real `curl` binary (token on stdin).
- We store ONLY consent + audit records (SQLite, data/app.db).
- Ministry data is fetched on demand; a short in-memory TTL cache avoids
  hammering the sandbox and is never written to disk.

Run:  python3 server/app.py   ->  http://localhost:8080
"""
import json
import mimetypes
import os
import re
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.parse
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
# Settings come from the environment (run.sh sets them per mode).
MODE = os.environ.get("CHHAT_MODE", "dev")                       # dev | deploy
HOST = os.environ.get("CHHAT_HOST", "127.0.0.1")
PORT = int(os.environ.get("CHHAT_PORT") or (sys.argv[1] if len(sys.argv) > 1 else 8080))
DB_PATH = Path(os.environ.get("CHHAT_DB") or ROOT / "data" / "app.db")
BASE = "https://sbh-api.tsc.gov.kh"
CACHE_TTL = 120

PERSON_RE = re.compile(r"^PERSON-[0-9]{4}$")
FIELDS = ("coverage", "shock", "identity", "payment")
PROGRAMMES = ("IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE")
PROG_OWNER = {"IDPOOR": "MOP", "HEF": "MOH", "NSSF": "MLVT", "FAMILY_PACKAGE": "MOSVY"}


# ------------------------------------------------------------------ config
def load_token():
    for line in (ROOT / ".env").read_text().splitlines():
        line = line.strip()
        if line.startswith("CAMDX_TOKEN"):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("CAMDX_TOKEN missing in .env")


TOKEN = load_token()


# ------------------------------------------------------------------ ministry client
_cache, _cache_lock = {}, threading.Lock()


class UpstreamError(Exception):
    pass


def camdx_get(path, **params):
    qs = urllib.parse.urlencode(params, safe="[],:")
    url = f"{BASE}{path}" + (f"?{qs}" if qs else "")
    now = time.time()
    with _cache_lock:
        hit = _cache.get(url)
        if hit and now - hit[0] < CACHE_TTL:
            return hit[1]
    cfg = f'header = "Authorization: Bearer {TOKEN}"\nurl = "{url}"\n'
    p = subprocess.run(
        ["curl", "-sS", "-g", "--max-time", "25", "-K", "-", "-w", "\n%{http_code}"],
        input=cfg, capture_output=True, text=True,
    )
    if p.returncode != 0:
        raise UpstreamError(p.stderr.strip() or "network error")
    body, _, code = p.stdout.rpartition("\n")
    if code != "200":
        raise UpstreamError(f"{code} {path}")
    data = json.loads(body)
    with _cache_lock:
        _cache[url] = (now, data)
    return data


def camdx_list(path, **params):
    return camdx_get(path, limit=100, **params)["items"]


# ------------------------------------------------------------------ own storage
def db():
    DB_PATH.parent.mkdir(exist_ok=True)
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    c.executescript(
        """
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
    )
    return c


def now_iso():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def create_consent(person_id, mode, purpose, fields, days):
    fields = [f for f in fields if f in FIELDS]
    if not fields:
        raise ValueError("no fields")
    cid = "CONSENT-" + uuid.uuid4().hex[:8].upper()
    exp = (datetime.now(timezone.utc).astimezone() + timedelta(days=days)).isoformat(timespec="seconds")
    with db() as c:
        c.execute(
            "INSERT INTO consents VALUES (?,?,?,?,?,?,?,NULL)",
            (cid, person_id, mode, purpose, json.dumps(fields), now_iso(), exp),
        )
    return cid


def active_consents(person_id):
    rows = db().execute(
        "SELECT * FROM consents WHERE person_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC",
        (person_id, now_iso()),
    ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["fields"] = json.loads(d["fields"])
        out.append(d)
    return out


def log_access(person_id, request_id, actor, purpose, consent_id, owner, route, decision):
    with db() as c:
        c.execute(
            "INSERT INTO audit(ts,request_id,person_id,actor,purpose,consent_id,owner,route,decision) VALUES (?,?,?,?,?,?,?,?,?)",
            (now_iso(), request_id, person_id, actor, purpose, consent_id, owner, route, decision),
        )


# ------------------------------------------------------------------ consent-gated access
class Denied(Exception):
    pass


class Session:
    """One logical request (e.g. 'clinic checks Dara'). Every ministry call is gated + logged."""

    def __init__(self, person_id, actor, purpose, needs):
        self.person_id, self.actor, self.purpose = person_id, actor, purpose
        self.request_id = uuid.uuid4().hex[:10]
        self.consents = active_consents(person_id)
        self.granted = {f for c in self.consents for f in c["fields"]}
        missing = [f for f in needs if f not in self.granted]
        if missing:
            log_access(person_id, self.request_id, actor, purpose, None, None, ",".join(missing), "DENIED")
            raise Denied(",".join(missing))
        self.consent_id = self.consents[0]["id"] if self.consents else None

    def has(self, field):
        return field in self.granted

    def get(self, field, path, **params):
        if not self.has(field):
            raise Denied(field)
        owner = path.split("/")[1].upper()
        log_access(self.person_id, self.request_id, self.actor, self.purpose, self.consent_id, owner, path, "ALLOWED")
        return camdx_get(path, **params)

    def note(self, owner, route):
        """Log that data owned by `owner` was read (link routes hide the true source)."""
        log_access(self.person_id, self.request_id, self.actor, self.purpose, self.consent_id, owner, route, "ALLOWED")

    def list(self, field, path, **params):
        return self.get(field, path, limit=100, **params)["items"]


# ------------------------------------------------------------------ domain logic
def best_status(records):
    """Pick the strongest status among coverage records for one programme."""
    today = date.today().isoformat()
    ranked = []
    for r in records:
        st = r["status"]
        vu = r.get("valid_until")
        if st == "ELIGIBLE" and vu and vu < today:
            st = "EXPIRED"
        rank = {"ELIGIBLE": 0, "PENDING": 1, "EXPIRED": 2, "NOT_ELIGIBLE": 3, "UNKNOWN": 4}.get(st, 4)
        ranked.append((rank, st, r))
    if not ranked:
        return {"status": "NONE"}
    _, st, r = min(ranked, key=lambda x: x[0])
    return {
        "status": st, "valid_until": r.get("valid_until"), "record": r["id"],
        "scope": "household" if r.get("household_id") and not r.get("person_id") else "person",
    }


def area_name(area_id, session):
    try:
        a = camdx_get(f"/mop/open-api/v1/geo-areas/{area_id}")
        return {"id": area_id, "kh": a.get("name_kh"), "en": a.get("name_en")}
    except UpstreamError:
        return {"id": area_id, "kh": None, "en": None}


def build_profile(person_id, actor, purpose, needs):
    s = Session(person_id, actor, purpose, needs)
    person = camdx_get(f"/moi/open-api/v1/people/{person_id}")  # name only; shown to the person's own session
    log_access(person_id, s.request_id, actor, purpose, s.consent_id, "MOI", f"/moi/open-api/v1/people/{person_id}", "ALLOWED")

    out = {
        "person": {"id": person_id, "name": person.get("full_name"), "name_kh": person.get("full_name_kh")},
        "granted": sorted(s.granted),
        "consent": {"id": s.consent_id, "expires_at": s.consents[0]["expires_at"] if s.consents else None,
                    "mode": s.consents[0]["mode"] if s.consents else None},
    }

    need_hh = s.has("coverage") or s.has("shock")
    households = []
    if need_hh:
        households = [h["household_id"] for h in s.list("coverage" if s.has("coverage") else "shock",
                                                        f"/moi/open-api/v1/people/{person_id}/households")]
    out["households"] = households

    def cov_task():
        recs = {r["id"]: r for r in s.list("coverage", f"/moi/open-api/v1/people/{person_id}/coverages")}
        for h in households:
            for r in s.list("coverage", f"/moi/open-api/v1/households/{h}/coverages"):
                recs[r["id"]] = r
        return list(recs.values())

    def shock_task():
        recs = {r["id"]: r for r in s.list("shock", f"/moi/open-api/v1/people/{person_id}/shock-events")}
        refs = {}
        for h in households:
            for r in s.list("shock", f"/moi/open-api/v1/households/{h}/shock-events"):
                recs[r["id"]] = r
            for r in s.list("shock", f"/moi/open-api/v1/households/{h}/social-referrals"):
                refs[r["id"]] = r
        return list(recs.values()), list(refs.values())

    with ThreadPoolExecutor(4) as ex:
        f_cov = ex.submit(cov_task) if s.has("coverage") else None
        f_shock = ex.submit(shock_task) if s.has("shock") else None
        f_doc = ex.submit(s.list, "identity", f"/moi/open-api/v1/people/{person_id}/identity-documents") if s.has("identity") else None
        f_pay = ex.submit(s.list, "payment", f"/moi/open-api/v1/people/{person_id}/payment-statuses") if s.has("payment") else None
        cov = f_cov.result() if f_cov else None
        shocks, refs = f_shock.result() if f_shock else (None, None)
        docs = f_doc.result() if f_doc else None
        pays = f_pay.result() if f_pay else None

    if cov is not None:
        for code in sorted({r["programme_code"] for r in cov}):
            s.note(PROG_OWNER.get(code, "?"), f"coverage/{code}")
        out["coverage"] = {}
        for p in PROGRAMMES:
            d = best_status([r for r in cov if r["programme_code"] == p])
            d["owner"] = PROG_OWNER[p]
            out["coverage"][p] = d
    if shocks is not None:
        if shocks:
            s.note("MOSVY", "shock-events")
        if refs:
            s.note("MOSVY", "social-referrals")
        shocks.sort(key=lambda x: x["occurred_on"], reverse=True)
        out["shocks"] = [{"id": x["id"], "type": x["event_type"], "date": x["occurred_on"], "area_id": x["area_id"]} for x in shocks]
        out["referrals"] = [{"status": r["status"], "priority": r["priority"]} for r in refs]
        if shocks:
            out["area"] = area_name(shocks[0]["area_id"], s)
    if docs is not None:
        s.note("MOI", "identity-documents")
        out["identity"] = {"person_status": person.get("identity_status"),
                           "docs": [{"type": d["document_type"], "status": d["status"]} for d in docs]}
    if pays is not None:
        if pays:
            s.note("MLVT", "payment-statuses")
        out["payments"] = [{"program": p["program"], "status": p["status"]} for p in pays]

    out["hints"], out["score"], out["level"] = suggest(out)
    return out


def suggest(p):
    """Our own SUGGESTIONS (not official decisions). Rules are app assumptions."""
    cov = p.get("coverage")
    shocks = p.get("shocks") or []
    hints, score = [], 0
    today = date.today()

    def active(code):
        return cov and cov[code]["status"] == "ELIGIBLE"

    shock_types = [x["type"] for x in shocks]
    top_shock = shock_types[0] if shock_types else None

    if cov:
        weights = {"IDPOOR": 30, "HEF": 20, "NSSF": 15, "FAMILY_PACKAGE": 10}
        for code, w in weights.items():
            st = cov[code]["status"]
            if st == "PENDING":
                score += w * 0.6          # already in process: less urgent than nothing
            elif st != "ELIGIBLE":
                score += w
        if shocks:
            if not active("IDPOOR") and cov["IDPOOR"]["status"] != "PENDING":
                hints.append({"code": "idpoor_review", "level": "high", "shock": top_shock})
            if cov["IDPOOR"]["status"] == "PENDING":
                hints.append({"code": "idpoor_followup", "level": "mid", "shock": top_shock})
            if not active("FAMILY_PACKAGE"):
                hints.append({"code": "family_pkg", "level": "mid", "shock": top_shock})
        if active("IDPOOR") and not active("HEF"):
            hints.append({"code": "hef_link", "level": "mid"})
        if ("JOB_LOSS" in shock_types or any(x["status"] in ("FAILED", "PENDING") for x in p.get("payments") or [])) and not active("NSSF"):
            hints.append({"code": "nssf_gap", "level": "mid"})
        if p.get("referrals") and any(r["status"] in ("APPROVED", "REFERRED") for r in p["referrals"]) \
                and not any(active(c) for c in PROGRAMMES):
            hints.append({"code": "delivery_gap", "level": "high"})
            score += 15
    ident = p.get("identity")
    if ident:
        bad = [d for d in ident["docs"] if d["status"] in ("LOST", "EXPIRED", "REVOKED")]
        if bad or ident["person_status"] not in (None, "VERIFIED"):
            hints.append({"code": "id_fix", "level": "high"})
            score += 15
    if shocks:
        try:  # recency: up to +10, fading to 0 over 180 days
            days = (today - date.fromisoformat(shocks[0]["date"])).days
            score += 10 * max(0.0, 1 - days / 180)
        except ValueError:
            pass
    score = round(score * 100 / 115)  # raw max is 115
    order = {"high": 0, "mid": 1, "low": 2}
    hints.sort(key=lambda h: order[h["level"]])
    level = "high" if score >= 60 else "mid" if score >= 30 else "low"
    return hints, score, level


# ------------------------------------------------------------------ routes
def directory():
    """Mock CamDigiKey sign-in list (demo only): people who have a shock event."""
    shocks = camdx_list("/mosvy/open-api/v1/shock-events")
    ids = []
    seen = set()
    for x in shocks:
        if x["person_id"] not in seen:
            seen.add(x["person_id"])
            ids.append((x["person_id"], x["event_type"]))
    people = {}
    off = 0
    while True:
        page = camdx_get("/moi/open-api/v1/people", limit=100, offset=off)
        for p in page["items"]:
            people[p["id"]] = p
        off += 100
        if off >= page["total"]:
            break
    out = []
    for pid, ev in ids:
        p = people.get(pid, {})
        out.append({"id": pid, "name": p.get("full_name"), "name_kh": p.get("full_name_kh"), "event": ev})
    out.sort(key=lambda r: r["id"])
    return out


def cases():
    rows = db().execute(
        "SELECT DISTINCT person_id FROM consents WHERE revoked_at IS NULL AND expires_at>?", (now_iso(),)
    ).fetchall()
    pids = [r["person_id"] for r in rows]

    def one(pid):
        try:
            return build_profile(pid, "caseworker", "screening", ["coverage", "shock"])
        except (Denied, UpstreamError):
            return None

    with ThreadPoolExecutor(6) as ex:
        res = [r for r in ex.map(one, pids) if r]
    res.sort(key=lambda r: (-r["score"], r["person"]["id"]))
    return res


def audit_view(person_id):
    c = db()
    rows = c.execute("SELECT * FROM audit WHERE person_id=? ORDER BY id DESC LIMIT 400", (person_id,)).fetchall()
    groups, order = {}, []
    for r in rows:
        g = groups.get(r["request_id"])
        if not g:
            g = groups[r["request_id"]] = {"ts": r["ts"], "actor": r["actor"], "purpose": r["purpose"],
                                           "consent_id": r["consent_id"], "owners": [], "decision": r["decision"], "calls": 0}
            order.append(r["request_id"])
        g["calls"] += 1
        if r["owner"] and r["owner"] not in g["owners"]:
            g["owners"].append(r["owner"])
    cons = [dict(r) for r in c.execute("SELECT * FROM consents WHERE person_id=? ORDER BY created_at DESC LIMIT 20", (person_id,))]
    for x in cons:
        x["fields"] = json.loads(x["fields"])
        x["active"] = x["revoked_at"] is None and x["expires_at"] > now_iso()
    return {"entries": [groups[k] for k in order[:40]], "consents": cons}


# ------------------------------------------------------------------ http
class H(BaseHTTPRequestHandler):
    server_version = "Chhat/0.1"

    def log_message(self, fmt, *a):
        sys.stderr.write("%s %s\n" % (self.command, self.path))

    def send_json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}") if n else {}

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        parts = [x for x in u.path.split("/") if x]
        q = urllib.parse.parse_qs(u.query)
        try:
            if parts[:1] == ["api"]:
                return self.api_get(parts[1:], q)
            return self.static(u.path)
        except Denied as e:
            self.send_json({"error": "no_consent", "missing": str(e)}, 403)
        except UpstreamError as e:
            self.send_json({"error": "upstream", "detail": str(e)}, 502)
        except Exception as e:  # noqa
            self.send_json({"error": "server", "detail": str(e)}, 500)

    def do_POST(self):
        parts = [x for x in urllib.parse.urlparse(self.path).path.split("/") if x]
        try:
            return self.api_post(parts[1:], self.body())
        except (ValueError, KeyError) as e:
            self.send_json({"error": "bad_request", "detail": str(e)}, 400)
        except Exception as e:  # noqa
            self.send_json({"error": "server", "detail": str(e)}, 500)

    def pid(self, s):
        if not PERSON_RE.match(s or ""):
            raise ValueError("bad person id")
        return s

    def api_get(self, p, q):
        if p == ["directory"]:
            return self.send_json(directory())
        if p == ["cases"]:
            return self.send_json(cases())
        if len(p) == 2 and p[0] == "me":
            return self.send_json(build_profile(self.pid(p[1]), "citizen", "self-view", ["coverage"]))
        if len(p) == 2 and p[0] == "clinic":
            prof = build_profile(self.pid(p[1]), "clinic", "care-visit", ["coverage"])
            # clinics get official statuses only; strip suggestions that rely on other scopes
            return self.send_json({k: prof[k] for k in ("person", "coverage", "consent", "granted", "hints")})
        if len(p) == 2 and p[0] == "audit":
            return self.send_json(audit_view(self.pid(p[1])))
        if len(p) == 2 and p[0] == "consent":
            return self.send_json({"active": active_consents(self.pid(p[1]))})
        self.send_json({"error": "not_found"}, 404)

    def api_post(self, p, b):
        if p == ["consent"]:
            pid = self.pid(b.get("person_id"))
            mode = b.get("mode", "self")
            if mode not in ("self", "clinic", "assisted"):
                raise ValueError("mode")
            days = 1 if mode == "clinic" else 90
            purpose = {"self": "screening", "clinic": "care-visit", "assisted": "screening"}[mode]
            cid = create_consent(pid, mode, purpose, b.get("fields") or [], days)
            return self.send_json({"id": cid})
        if p == ["consent", "revoke"]:
            pid = self.pid(b.get("person_id"))
            with db() as c:
                c.execute("UPDATE consents SET revoked_at=? WHERE person_id=? AND revoked_at IS NULL", (now_iso(), pid))
            return self.send_json({"ok": True})
        if p == ["demo", "seed"]:
            n = 0
            for r in directory():
                if not active_consents(r["id"]):
                    create_consent(r["id"], "assisted", "screening", list(FIELDS), 90)
                    n += 1
            return self.send_json({"enrolled": n})
        self.send_json({"error": "not_found"}, 404)

    def static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        f = (WEB / rel).resolve()
        if WEB.resolve() not in f.parents and f != WEB.resolve() or not f.is_file():
            f = WEB / "index.html"  # SPA fallback
        data = f.read_bytes()
        ctype = mimetypes.guess_type(str(f))[0] or "application/octet-stream"
        if f.suffix == ".webmanifest":
            ctype = "application/manifest+json"
        self.send_response(200)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text/", "application/javascript")) else ""))
        self.send_header("Content-Length", str(len(data)))
        # dev: always revalidate. deploy: short cache for assets, never for the HTML shell.
        cache = "no-cache" if MODE == "dev" or f.suffix in (".html", ".js") or f.name == "sw.js" else "public, max-age=300"
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    DB_PATH.parent.mkdir(exist_ok=True)
    db().close()
    print(f"Chhat [{MODE}] on http://{HOST}:{PORT}  db={DB_PATH}", flush=True)
    ThreadingHTTPServer((HOST, PORT), H).serve_forever()
