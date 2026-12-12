#!/usr/bin/env python3
"""A QR must die at its lifeline. Ages a share in the local SQLite DB, then checks the API refuses it.
Usage (backend running with the same CHHAT_DB):  CHHAT_DB=... .venv/bin/python scripts/expiry_test.py [http://127.0.0.1:8081]"""
import http.cookiejar, json, os, sqlite3, sys, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from app import camdx, card  # noqa: E402

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081").rstrip("/")
DB = os.environ.get("CHHAT_DB") or str(ROOT / "data" / "app-dev.db")
SEED = {i["id"]: i for i in json.loads((ROOT / "backend/seed/institutions.json").read_text())["institutions"]}


class C:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(self, m, path, body=None):
        req = urllib.request.Request(BASE + path, method=m, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
        try:
            with self.op.open(req, timeout=60) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")


docs = {d["person_id"]: d for d in camdx.list_every("/moi/open-api/v1/identity-documents", document_type="NATIONAL_ID")}
people = {p["id"]: p for p in camdx.list_every("/moi/open-api/v1/people")}
pid = next(i for i in sorted({s["person_id"] for s in camdx.list_all("/mosvy/open-api/v1/shock-events")}) if docs[i]["status"] == "VALID")
p, d = people[pid], docs[pid]
code = card.encode({"n": d["document_ref"], "en": p["full_name"], "kh": p["full_name_kh"], "dob": p["dob"], "g": p["gender"], "iss": d["issued_date"]})

cit, inst = C(), C()
cit.call("POST", "/api/auth/citizen", {"card": code, "pin": "246810", "face": "simulated"})
inst.call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": SEED["HC-01"]["passcode"]})
st, q1 = cit.call("GET", "/api/me/qr")
st, q2 = cit.call("GET", "/api/me/qr")
st, first = inst.call("POST", "/api/scan", {"code": q1["code"]})
ok = st == 200
print(("  ok   " if ok else "  FAIL ") + "a live QR scans")
gid = first["share"]["id"]
cit.call("POST", f"/api/me/requests/{gid}", {"approve": True, "pin": "246810"})
st, q3 = cit.call("GET", "/api/me/qr")
other = C()
other.call("POST", "/api/auth/institution", {"institution_id": "HC-02", "passcode": SEED["HC-02"]["passcode"]})
st, waiting = other.call("POST", "/api/scan", {"code": q3["code"]})
wid = waiting["share"]["id"]
with sqlite3.connect(DB) as c:
    c.execute("UPDATE grants SET expires_at=? WHERE id=?", ("2000-01-01T00:00:00+07:00", wid))   # nobody answered in time        # the QR on screen ran past its ttl; the visit window ran past its lifeline
    c.execute("UPDATE qr_tokens SET expires_at=1 WHERE token=?", (q2["code"].split(":", 1)[1],))
    past = (datetime.now(timezone.utc).astimezone() - timedelta(seconds=5)).isoformat(timespec="seconds")
    c.execute("UPDATE grants SET expires_at=? WHERE id=?", (past, gid))
r1 = inst.call("POST", "/api/scan", {"code": q2["code"]})
r2 = inst.call("GET", f"/api/scan/status/{gid}")
r3 = other.call("GET", f"/api/scan/result/{wid}")
r4 = cit.call("POST", f"/api/me/requests/{wid}", {"approve": True, "pin": "246810"})
checks = [("an expired QR cannot be scanned", r1[0] == 404 and r1[1].get("error") == "qr_invalid"),
          ("the visit window ends at its lifeline (status inactive)", r2[0] == 200 and r2[1]["active"] is False),
          ("an unanswered request counts as not approved", r3[0] == 403 and r3[1].get("error") == "not_approved"),
          ("and cannot be approved late", r4[0] == 409)]
for label, good in checks:
    print(("  ok   " if good else "  FAIL ") + label)
sys.exit(0 if ok and all(g for _, g in checks) else 1)
