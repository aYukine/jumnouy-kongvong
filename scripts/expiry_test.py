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
cit.call("POST", "/api/auth/citizen", {"card": code})
inst.call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": SEED["HC-01"]["passcode"]})
st, share = cit.call("POST", "/api/me/shares", {"items": ["HEF"], "minutes": 5})
assert st == 200, (st, share)
ok = inst.call("POST", "/api/scan", {"code": share["code"]})[0] == 200
print(("  ok   " if ok else "  FAIL ") + "alive QR scans")
past = (datetime.now(timezone.utc).astimezone() - timedelta(seconds=5)).isoformat(timespec="seconds")
with sqlite3.connect(DB) as c:
    c.execute("UPDATE shares SET expires_at=? WHERE id=?", (past, share["id"]))
r1 = inst.call("POST", "/api/scan", {"code": share["code"]})
r2 = inst.call("GET", f"/api/scan/status/{share['id']}")
r3 = cit.call("GET", "/api/me/shares")[1]
checks = [("expired QR cannot be scanned", r1[0] == 404), ("status reports the lifeline is over", r2[0] == 200 and r2[1]["active"] is False),
          ("expired share no longer exposes its code", all("code" not in x for x in r3 if x["id"] == share["id"]))]
for label, good in checks:
    print(("  ok   " if good else "  FAIL ") + label)
sys.exit(0 if ok and all(g for _, g in checks) else 1)
