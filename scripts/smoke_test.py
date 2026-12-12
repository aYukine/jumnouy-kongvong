#!/usr/bin/env python3
"""End-to-end API smoke test (needs a running backend).  Usage: .venv/bin/python scripts/smoke_test.py [http://127.0.0.1:8081]
Uses a throwaway DB if you start the backend with CHHAT_DB pointing at one."""
import http.cookiejar
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from app import camdx, card  # noqa: E402

SEED = {i["id"]: i for i in json.loads((ROOT / "backend" / "seed" / "institutions.json").read_text())["institutions"]}
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081").rstrip("/")
fails = 0


class Client:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, method, path, body=None):
        req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                     headers={"Content-Type": "application/json"})
        try:
            with self.op.open(req, timeout=60) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except ValueError:
                return e.code, {"raw": raw[:80].decode(errors="replace")}


def check(label, cond, extra=""):
    global fails
    print(("  ok   " if cond else "  FAIL ") + label + (f"  {extra}" if extra and not cond else ""))
    fails += 0 if cond else 1


docs = {d["person_id"]: d for d in camdx.list_every("/moi/open-api/v1/identity-documents", document_type="NATIONAL_ID")}
people = {p["id"]: p for p in camdx.list_every("/moi/open-api/v1/people")}
shocked = sorted({s["person_id"] for s in camdx.list_all("/mosvy/open-api/v1/shock-events")})


def code_for(pid, **over):
    p, d = people[pid], docs[pid]
    f = {"n": d["document_ref"], "en": p["full_name"], "kh": p["full_name_kh"], "dob": p["dob"], "g": p["gender"], "iss": d["issued_date"]}
    return card.encode({**f, **over})


by_status = {s: next(i for i in shocked if docs[i]["status"] == s) for s in ("VALID", "EXPIRED", "LOST")}
valid, valid2 = [i for i in shocked if docs[i]["status"] == "VALID"][:2]

print("no session -> no data")
anon = Client()
for m, path, body in [("GET", "/api/me", None), ("GET", "/api/me/shares", None), ("GET", "/api/me/log", None), ("POST", "/api/me/shares", {"items": ["HEF"], "minutes": 5}),
                      ("POST", "/api/scan", {"code": "jomnuy:abc"}), ("GET", "/api/directory", None), ("GET", f"/api/me/{valid}", None)]:
    st, _ = anon.call(m, path, body)
    check(f"{m} {path} -> {st} (expect 401/404)", st in (401, 404))

print("card checks")
st, b = anon.call("POST", "/api/auth/card", {"card": code_for(valid)})
check("valid card verifies", st == 200 and set(b.get("verified", [])) == {"name_en", "name_kh", "dob", "gender", "issued"}, str(b))
check("number is masked", "•" in b.get("number", "") and docs[valid]["document_ref"] not in json.dumps(b))
for label, c, code in [("expired ID refused", code_for(by_status["EXPIRED"]), "id_expired"), ("lost ID refused", code_for(by_status["LOST"]), "id_lost"),
                       ("data differs from MOI refused", code_for(valid, dob="1999-09-09"), "card_mismatch"),
                       ("tampered card refused", code_for(valid, dob="1999-09-09").rsplit(".", 1)[0] + "." + code_for(valid).rsplit(".", 1)[1], "card_invalid"),
                       ("garbage refused", "JMNY-ID1.abc.def", "card_invalid"), ("unknown number refused", code_for(valid, n="DOC-9999"), "card_invalid")]:
    st, b = Client().call("POST", "/api/auth/card", {"card": c})
    check(label, st in (401, 403) and b.get("error") == code, f"{st} {b}")

print("citizen sign-in (ID card alone)")
cit = Client()
st, b = cit.call("POST", "/api/auth/citizen", {"card": code_for(valid)})
check("a valid card signs in, no phone needed", st == 200 and b.get("role") == "citizen", f"{st} {b}")
for label, c, code in [("expired card cannot sign in", code_for(by_status["EXPIRED"]), "id_expired"), ("lost card cannot sign in", code_for(by_status["LOST"]), "id_lost"),
                       ("tampered card cannot sign in", code_for(valid, dob="1999-09-09").rsplit(".", 1)[0] + "." + code_for(valid).rsplit(".", 1)[1], "card_invalid"),
                       ("card that disagrees with MOI cannot sign in", code_for(valid, dob="1999-09-09"), "card_mismatch")]:
    st, b = Client().call("POST", "/api/auth/citizen", {"card": c})
    check(label, st in (401, 403) and b.get("error") == code, f"{st} {b}")
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid), "phone": "012 345 678"})
check("an extra phone field is simply ignored", st == 200, f"{st} {b}")
st, me = cit.call("GET", "/api/me")
check("/api/me returns own full record", st == 200 and me["person"]["id"] == valid and "coverage" in me and "hints" in me, str(me)[:120])

print("institutions")
st, b = Client().call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": "wrong"})
check("wrong passcode refused", st == 401 and b.get("error") == "bad_credentials", f"{st} {b}")
check("passcode of another institute refused", Client().call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": SEED["SW-01"]["passcode"]})[0] == 401)
check("unknown institute refused", Client().call("POST", "/api/auth/institution", {"institution_id": "XX-99", "passcode": "x"})[0] == 401)
st, lst = anon.call("GET", "/api/institutions")
check("picker lists seeded institutes (names only, no secrets)", st == 200 and len(lst) == len(SEED) and "passcode" not in json.dumps(lst) and "pass_hash" not in json.dumps(lst))
inst = {}
for iid in ("HC-01", "SW-01", "PL-01", "NS-01", "ID-01"):
    c = Client(); st, b = c.call("POST", "/api/auth/institution", {"institution_id": iid, "passcode": SEED[iid]["passcode"]})
    check(f"{iid} signs in", st == 200 and b.get("role") == "institution", f"{st} {b}")
    inst[iid] = c
st, _ = cit.call("POST", "/api/scan", {"code": "jomnuy:" + "x" * 8})
check("a citizen cannot scan", st == 401)
st, _ = inst["HC-01"].call("GET", "/api/me")
check("an institution cannot read /api/me", st == 401)

print("the citizen chooses what a QR shows")
for label, body in [("empty selection refused", {"items": [], "minutes": 5}), ("unknown item refused", {"items": ["EVERYTHING"], "minutes": 5}), ("odd lifespan refused", {"items": ["HEF"], "minutes": 999})]:
    st, _ = cit.call("POST", "/api/me/shares", body)
    check(label, st == 422, str(st))
st, s1 = cit.call("POST", "/api/me/shares", {"items": ["HEF", "shock"], "minutes": 5})
check("QR created for HEF + shocks", st == 200 and s1["active"] and s1["code"].startswith("jomnuy:") and valid not in json.dumps(s1), str(s1))
st, r = inst["HC-01"].call("POST", "/api/scan", {"code": s1["code"]})
check("scan returns exactly HEF + shocks", st == 200 and set(r.get("coverage", {})) == {"HEF"} and "shocks" in r, str(r)[:200])
check("nothing else leaks (no IDPoor/NSSF/ID/payments/suggestions/score)", not any(k in r for k in ("identity", "payments", "hints", "score", "level", "households", "referrals")) and "IDPOOR" not in r["coverage"])
check("scan shows a share reference, not the person id", r["person"]["id"].startswith("SHARE-") and valid not in json.dumps(r))
check("lifeline is sent with the data", r["share"]["expires_at"] == s1["expires_at"])
st, r2 = inst["HC-01"].call("POST", "/api/scan", {"code": s1["code"]})
check("the same institution may re-scan within the lifeline", st == 200)
st, b = inst["SW-01"].call("POST", "/api/scan", {"code": s1["code"]})
check("another institution cannot use the same QR", st == 403 and b.get("error") == "qr_used", f"{st} {b}")
st, b = inst["HC-01"].call("GET", f"/api/scan/status/{s1['id']}")
check("status: alive for the institution that scanned", st == 200 and b["active"] is True)
st, _ = inst["SW-01"].call("GET", f"/api/scan/status/{s1['id']}")
check("status: hidden from other institutions", st == 404)
st, b = inst["HC-01"].call("POST", "/api/scan", {"code": "jomnuy:doesnotexist"})
check("unknown QR refused", st == 404 and b.get("error") == "qr_invalid")

st, s2 = cit.call("POST", "/api/me/shares", {"items": ["IDPOOR", "identity"], "minutes": 15})
st, r = inst["ID-01"].call("POST", "/api/scan", {"code": s2["code"]})
check("a different QR shows a different selection (IDPoor + ID)", st == 200 and set(r.get("coverage", {})) == {"IDPOOR"} and "identity" in r and "shocks" not in r, str(r)[:200])
st, s3 = cit.call("POST", "/api/me/shares", {"items": ["NSSF", "payment"], "minutes": 60})
st, r = inst["NS-01"].call("POST", "/api/scan", {"code": s3["code"]})
check("NSSF + payments only", st == 200 and set(r.get("coverage", {})) == {"NSSF"} and "payments" in r and "identity" not in r, str(r)[:200])

print("log + ending a QR")
st, lg = cit.call("GET", "/api/me/log")
owners1 = {o for e in lg["entries"] for o in e["owners"]}
check("log lists the scanning institutions", {"HC-01", "ID-01", "NS-01"} <= {e["institution_id"] for e in lg["entries"]}, str(lg)[:200])
allowed = {"HC-01": {"MOI", "MOH", "MOSVY"}, "ID-01": {"MOI", "MOP"}, "NS-01": {"MOI", "MLVT"}}   # owners of exactly what each QR shared
check("a scan's log names only ministries that own the shared items", all(set(e["owners"]) <= allowed[e["institution_id"]] for e in lg["entries"] if e["institution_id"] in allowed and e["decision"] == "ALLOWED"),
      str([(e["institution_id"], e["owners"]) for e in lg["entries"]]))
st, mine = cit.call("GET", "/api/me/shares")
check("my QR list: active ones carry a code and the scanner's name", all("code" in x for x in mine if x["active"]) and any(x.get("bound_to", {}).get("id") == "HC-01" for x in mine))
other = Client(); other.call("POST", "/api/auth/citizen", {"card": code_for(valid2)})
other.call("POST", f"/api/me/shares/{s1['id']}/end", {})
st, b = inst["HC-01"].call("GET", f"/api/scan/status/{s1['id']}")
check("another citizen cannot end my QR", st == 200 and b["active"] is True)
st, b = other.call("GET", "/api/me/shares")
check("another citizen's list is separate", st == 200 and b == [], str(b)[:100])
st, _ = cit.call("POST", f"/api/me/shares/{s1['id']}/end", {})
st, b = inst["HC-01"].call("GET", f"/api/scan/status/{s1['id']}")
check("ending a QR kills the scanner's access at once", st == 200 and b["active"] is False, str(b))
st, b = inst["HC-01"].call("POST", "/api/scan", {"code": s1["code"]})
check("an ended QR cannot be scanned again", st == 404 and b.get("error") == "qr_invalid", f"{st} {b}")
st, mine = cit.call("GET", "/api/me/shares")
check("an ended QR no longer exposes its code", all("code" not in x for x in mine if not x["active"]))
cit.call("POST", "/api/me/shares/end-all", {})
st, b = inst["NS-01"].call("GET", f"/api/scan/status/{s3['id']}")
check("end-all ends every QR", b["active"] is False)
st, _ = cit.call("POST", "/api/auth/logout", {}); st, b = cit.call("GET", "/api/me")
check("logout ends the session", st == 401)

print(f"\n{'ALL PASSED' if not fails else str(fails) + ' FAILED'}")
sys.exit(1 if fails else 0)
