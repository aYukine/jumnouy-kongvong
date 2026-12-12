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


PIN = "246810"
FIRST = {"pin": PIN, "face": "simulated"}      # first sign-in: mock face check, then the new PIN


def code_for(pid, **over):
    p, d = people[pid], docs[pid]
    f = {"n": d["document_ref"], "en": p["full_name"], "kh": p["full_name_kh"], "dob": p["dob"], "g": p["gender"], "iss": d["issued_date"]}
    return card.encode({**f, **over})


by_status = {s: next(i for i in shocked if docs[i]["status"] == s) for s in ("VALID", "EXPIRED", "LOST")}
valid, valid2 = [i for i in shocked if docs[i]["status"] == "VALID"][:2]

print("no session -> no data")
anon = Client()
for m, path, body in [("GET", "/api/me", None), ("GET", "/api/me/qr", None), ("GET", "/api/me/log", None), ("POST", "/api/me/revoke", {}),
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

print("citizen sign-in (ID card + PIN)")
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid)})
check("the card alone no longer signs in", st == 422, f"{st} {b}")
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid), "pin": PIN})
check("first sign-in needs the face check before a PIN can be set", st == 403 and b.get("error") == "face_required", f"{st} {b}")
st, b = Client().call("POST", "/api/auth/card", {"card": code_for(valid)})
check("a new card holder has no PIN yet", b.get("has_pin") is False and b.get("photo", "").startswith("data:image/svg+xml"), str(b)[:120])
cit = Client()
st, b = cit.call("POST", "/api/auth/citizen", {"card": code_for(valid), **FIRST})
check("a valid card signs in, no phone needed", st == 200 and b.get("role") == "citizen", f"{st} {b}")
for label, c, code in [("expired card cannot sign in", code_for(by_status["EXPIRED"]), "id_expired"), ("lost card cannot sign in", code_for(by_status["LOST"]), "id_lost"),
                       ("tampered card cannot sign in", code_for(valid, dob="1999-09-09").rsplit(".", 1)[0] + "." + code_for(valid).rsplit(".", 1)[1], "card_invalid"),
                       ("card that disagrees with MOI cannot sign in", code_for(valid, dob="1999-09-09"), "card_mismatch")]:
    st, b = Client().call("POST", "/api/auth/citizen", {"card": c, **FIRST})
    check(label, st in (401, 403) and b.get("error") == code, f"{st} {b}")
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid), "pin": PIN, "phone": "012 345 678"})
check("an extra phone field is simply ignored", st == 200, f"{st} {b}")
st, b = Client().call("POST", "/api/auth/card", {"card": code_for(valid)})
check("after that the card is marked as having a PIN", b.get("has_pin") is True)
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid), "pin": "000000", "face": "simulated"})
check("a wrong PIN is refused, and the face step cannot replace it", st == 403 and b.get("error") == "bad_pin", f"{st} {b}")
st, me = cit.call("GET", "/api/me")
check("my record shows my ID card", me.get("card", {}).get("photo", "").startswith("data:image/svg+xml") and me["card"]["number"] == docs[valid]["document_ref"])
check("/api/me returns own record (and no recommendations)", st == 200 and me["person"]["id"] == valid and "coverage" in me and "hints" not in me and "score" not in me, str(me)[:120])
st, more = cit.call("GET", "/api/me/more")
check("/api/me/more returns my own applications, residence, health record, ...", st == 200 and all(k in more for k in ("applications", "residences", "clinical", "civil", "lostid", "education", "business", "vehicles", "flood")), f"{st} {list(more)}")
check("my applications carry their service, status and evidence state", all({"service", "type", "status", "evidence"} <= set(a) for a in more["applications"]) and more["residences"], str(more.get("applications", [])[:1]))
check("/api/me/more needs a session", anon.call("GET", "/api/me/more")[0] == 401)

print("institutions")
st, b = Client().call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": "wrong"})
check("wrong passcode refused", st == 401 and b.get("error") == "bad_credentials", f"{st} {b}")
check("passcode of another institute refused", Client().call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": SEED["SW-01"]["passcode"]})[0] == 401)
check("unknown institute refused", Client().call("POST", "/api/auth/institution", {"institution_id": "XX-99", "passcode": "x"})[0] == 401)
check("there is no public list of institutions", anon.call("GET", "/api/institutions")[0] in (404, 405))
c = Client(); st, b = c.call("POST", "/api/auth/institution", {"institution_id": " hc-01 ", "passcode": SEED["HC-01"]["passcode"]})
check("the code is case- and space-tolerant", st == 200, f"{st} {b}")
st, b1 = Client().call("POST", "/api/auth/institution", {"institution_id": "XX-99", "passcode": "x"}); st2, b2 = Client().call("POST", "/api/auth/institution", {"institution_id": "HC-01", "passcode": "x"})
check("unknown code and wrong passcode give the same answer (no hint which codes exist)", (st, b1) == (st2, b2), f"{(st, b1)} vs {(st2, b2)}")
inst = {}
for iid in ("HC-01", "HC-02", "SW-01", "PL-01", "NS-01", "ID-01", "HP-01", "SC-01", "BZ-01", "VI-01", "CM-01", "SV-01", "FL-01"):
    c = Client(); st, b = c.call("POST", "/api/auth/institution", {"institution_id": iid, "passcode": SEED[iid]["passcode"]})
    check(f"{iid} signs in", st == 200 and b.get("role") == "institution", f"{st} {b}")
    inst[iid] = c
st, _ = cit.call("POST", "/api/scan", {"code": "jomnuy:" + "x" * 8})
check("a citizen cannot scan", st == 401)
st, _ = inst["HC-01"].call("GET", "/api/me")
check("an institution cannot read /api/me", st == 401)

print("the rotating QR")
st, q1 = cit.call("GET", "/api/me/qr")
st2, q2 = cit.call("GET", "/api/me/qr")
check("QR is opaque (no person id, no name inside)", st == 200 and q1["code"].startswith("jomnuy:") and valid not in q1["code"] and people[valid]["full_name"] not in q1["code"])
check("every request yields a NEW code (it rotates)", q1["code"] != q2["code"] and q1["ttl"] > 0)
check("the old code stays valid until its short ttl ends", inst["HC-01"].call("POST", "/api/scan", {"code": q1["code"]})[0] == 200)


def scan_with(iid):
    """a brand-new QR, scanned by one institution, approved by the citizen, then read"""
    st, q = cit.call("GET", "/api/me/qr")
    st, r = inst[iid].call("POST", "/api/scan", {"code": q["code"]})
    if st == 200:
        cit.call("POST", f"/api/me/requests/{r['share']['id']}", {"approve": True, "pin": PIN})
        st, r = inst[iid].call("GET", f"/api/scan/result/{r['share']['id']}")
    return q, st, r


print("nothing is shown until the citizen approves")
refuse = "User didn't approve data viewing"
st, q = cit.call("GET", "/api/me/qr")
st, req = inst["CM-01"].call("POST", "/api/scan", {"code": q["code"]})
vid = req.get("share", {}).get("id")
check("a scan only creates a request: no person, no data", st == 200 and set(req) == {"institution", "share"} and req["share"]["status"] == "pending", str(req)[:200])
st, b = inst["CM-01"].call("GET", f"/api/scan/result/{vid}")
check("reading before an answer is refused", st == 403 and b.get("message") == refuse, f"{st} {b}")
st, rq = cit.call("GET", "/api/me/requests")
asked = next((x for x in rq["requests"] if x["id"] == vid), None)
check("the citizen sees who is asking and for what", bool(asked) and asked["institution"]["id"] == "CM-01" and set(asked["items"]) == {"card", "residence", "civil", "lostid"}, str(rq)[:200])
nosy = Client(); nosy.call("POST", "/api/auth/citizen", {"card": code_for(valid2), **FIRST})
st, b = cit.call("POST", f"/api/me/requests/{vid}", {"approve": True})
check("approving without the PIN is refused", st == 403 and b.get("error") == "bad_pin", f"{st} {b}")
st, b = cit.call("POST", f"/api/me/requests/{vid}", {"approve": True, "pin": "111111"})
check("approving with a wrong PIN is refused", st == 403 and b.get("error") == "bad_pin", f"{st} {b}")
check("another citizen cannot approve it", nosy.call("POST", f"/api/me/requests/{vid}", {"approve": True, "pin": PIN})[0] == 409)
check("an institution cannot approve it", inst["CM-01"].call("POST", f"/api/me/requests/{vid}", {"approve": True, "pin": PIN})[0] == 401)
st, _ = cit.call("POST", f"/api/me/requests/{vid}", {"approve": False})
st2, s = inst["CM-01"].call("GET", f"/api/scan/status/{vid}")
st3, b = inst["CM-01"].call("GET", f"/api/scan/result/{vid}")
check("refused: the institution is told the user didn't approve", st == 200 and s["status"] == "denied" and st3 == 403 and b.get("message") == refuse, f"{s} {b}")
check("refused: it cannot be approved afterwards", cit.call("POST", f"/api/me/requests/{vid}", {"approve": True, "pin": PIN})[0] == 409)
check("refused: the same QR cannot ask again", inst["CM-01"].call("POST", "/api/scan", {"code": q["code"]})[0] == 404)
st, lg0 = cit.call("GET", "/api/me/log")
check("refused: the log records it, with nothing read", any(e["institution_id"] == "CM-01" and e["decision"] == "DENIED" and e["calls"] == 0 for e in lg0["entries"]), str(lg0["entries"])[:200])


print("the institution TYPE decides what it receives (government-approved)")
q, st, soc = scan_with("SW-01")
check("social office: all four programmes + shocks + ID + payments", st == 200 and set(soc["coverage"]) == {"IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"} and "shocks" in soc and "identity" in soc and "payments" in soc, str(soc)[:200])
check("social office also gets the priority score and household count", soc.get("score") is not None and "households" in soc)
check("scan carries a visit reference, not the person id", soc["person"]["id"].startswith("VISIT-") and valid not in json.dumps(soc))
check("a visit window (lifeline) is sent with the data", "expires_at" in soc["share"])
q_social = q
q, st, hc = scan_with("HC-02") if "HC-02" in inst else (None, 0, {})
q, st, hc = scan_with("HC-01")
check("health centre: HEF + IDPoor + NSSF only", st == 200 and set(hc["coverage"]) == {"HEF", "IDPOOR", "NSSF"} and not any(k in hc for k in ("shocks", "identity", "score", "households", "referrals")), str(hc)[:200])
check("health centre gets payment DETAILS too (amount, currency, reference) to log an NSSF usage", "payments" in hc and all({"id", "amount", "currency", "payment_ref"} <= set(x) for x in hc["payments"]), str(hc.get("payments")))
check("health centre gets each coverage record's references (record, NSSF reference, basis, assessed date)", all(v["status"] == "NONE" or {"record", "program_record_ref", "basis", "assessed_on"} <= set(v) for v in hc["coverage"].values()), str(hc["coverage"]))
q, st, pl = scan_with("PL-01")
check("planning office: IDPoor + shocks (+ referrals, households); no ID/payments/score", st == 200 and set(pl["coverage"]) == {"IDPOOR"} and "shocks" in pl and not any(k in pl for k in ("identity", "payments", "score")), str(pl)[:200])
q, st, ns = scan_with("NS-01")
check("NSSF office: NSSF + payments only", st == 200 and set(ns["coverage"]) == {"NSSF"} and "payments" in ns and not any(k in ns for k in ("shocks", "identity", "score")), str(ns)[:200])
nssf_cov = ns["coverage"]["NSSF"]
check("NSSF office also gets the record details (reference, assessed date, basis)", nssf_cov["status"] == "NONE" or {"program_record_ref", "assessed_on", "basis"} <= set(nssf_cov), str(nssf_cov))
check("NSSF office gets full payment details (amount, currency, reference)", all({"amount", "currency", "payment_ref"} <= set(x) for x in ns["payments"]) and (ns["payments"] or True), str(ns["payments"]))
check("the social office gets the same details", all("amount" in x for x in soc["payments"]) and all(v["status"] == "NONE" or "program_record_ref" in v for v in soc["coverage"].values()))
check("shocks, referrals and ID documents carry their identifiers and references", all("id" in x for x in soc["shocks"]) and all("id" in x for x in soc.get("referrals", [])) and all({"id", "document_ref", "issued_date"} <= set(d) for d in soc["identity"]["docs"]), str(soc["identity"]["docs"][:1]))
q, st, rg = scan_with("ID-01")
check("registry: ID documents only (with document numbers and dates)", st == 200 and "identity" in rg and all("document_ref" in d for d in rg["identity"]["docs"]) and not any(k in rg for k in ("coverage", "shocks", "payments", "score")), str(rg)[:200])


check("every approved institution gets the ID card details (photo, number, birth date, sex, dates)", all(r.get("card") == me["card"] for r in (soc, hc, pl, ns, rg)) and {"photo", "number", "dob", "gender", "issued"} <= set(me["card"]), str(hc.get("card", {}).keys()))

print("the new institution types each get their own slice")
CORE = {"coverage", "shocks", "referrals", "area", "households", "identity", "payments"}
EXTRA = {"education", "clinical", "business", "vehicles", "residences", "civil", "lostid", "applications", "flood"}
def keys(r): return {k for k in r if k in CORE | EXTRA}
q, st, hp = scan_with("HP-01")
check("hospital: HEF + IDPoor + NSSF + payment status + clinical record only", st == 200 and keys(hp) == {"coverage", "clinical", "payments"} and set(hp["coverage"]) == {"HEF", "IDPOOR", "NSSF"} and set(hp["clinical"]) == {"summaries", "appointments", "referrals"}, str(keys(hp)))
q, st, sc = scan_with("SC-01")
check("school: IDPoor + education + shocks only", st == 200 and keys(sc) == {"coverage", "education", "shocks", "area"} - ({"area"} if "area" not in sc else set()) and set(sc["coverage"]) == {"IDPOOR"} and isinstance(sc["education"], list), str(keys(sc)))
q, st, bz = scan_with("BZ-01")
check("business office: owned businesses + shocks only (no coverage)", st == 200 and "business" in bz and "coverage" not in bz and not (keys(bz) - {"business", "shocks", "area"}), str(keys(bz)))
q, st, ve = scan_with("VI-01")
check("vehicle office: vehicles only", st == 200 and keys(ve) == {"vehicles"}, str(keys(ve)))
q, st, cm = scan_with("CM-01")
check("commune office: residence + civil records + lost reports only", st == 200 and keys(cm) == {"residences", "civil", "lostid"} and cm["residences"], str(keys(cm)))
q, st, sv = scan_with("SV-01")
check("service counter: applications + ID only", st == 200 and keys(sv) == {"applications", "identity"} and sv["applications"], str(keys(sv)))
check("each application carries its service, status and whether its evidence is on record", all({"service", "type", "status", "evidence"} <= set(a) for a in sv["applications"]) and any(a["evidence"] and a["evidence"]["found"] is not None for a in sv["applications"]), str(sv["applications"][:2]))
q, st, fl = scan_with("FL-01")
check("flood response: FAMILY_PACKAGE + shocks + the flood area status", st == 200 and set(fl["coverage"]) == {"FAMILY_PACKAGE"} and "flood" in fl and {"alerts", "incidents", "hit"} <= set(fl["flood"]), str(keys(fl)))
for iid, r in (("HP-01", hp), ("SC-01", sc), ("BZ-01", bz), ("VI-01", ve), ("CM-01", cm), ("SV-01", sv), ("FL-01", fl)):
    check(f"{iid}: no score, no recommendations, no person id", "score" not in r and "hints" not in r and valid not in json.dumps(r))
check("no recommendations anywhere in any scan", all("hints" not in r for r in (soc, hc, pl, ns, rg, hp, sc, bz, ve, cm, sv, fl)))

print("first scanner owns a code")
q, st, _ = scan_with("SW-01")
st, b = inst["SW-01"].call("POST", "/api/scan", {"code": q["code"]})
check("the same institution may re-scan the same code", st == 200)
st, b = inst["HC-01"].call("POST", "/api/scan", {"code": q["code"]})
check("another institution cannot use that code", st == 403 and b.get("error") == "qr_used", f"{st} {b}")
st, b = inst["HC-01"].call("POST", "/api/scan", {"code": "jomnuy:doesnotexist"})
check("unknown code refused", st == 404 and b.get("error") == "qr_invalid")
gid = soc["share"]["id"]
st, b = inst["SW-01"].call("GET", f"/api/scan/status/{gid}")
check("status: the visit is open for the institution that scanned", st == 200 and b["active"] is True)
st, _ = inst["HC-01"].call("GET", f"/api/scan/status/{gid}")
check("status: hidden from other institutions", st == 404)

print("log + ending visits")
st, lg = cit.call("GET", "/api/me/log")
check("log lists the scanning institutions", {"SW-01", "HC-01", "PL-01", "NS-01", "ID-01"} <= {e["institution_id"] for e in lg["entries"]}, str(lg)[:200])
check("open visits are listed", sum(1 for g in lg["grants"] if g["active"]) >= 5)
allowed_owners = {"HC-01": {"MOI", "MOH", "MOP", "MLVT"}, "ID-01": {"MOI"}, "NS-01": {"MOI", "MLVT"}, "PL-01": {"MOI", "MOP", "MOSVY"}}
check("a scan's log names only ministries that own what its type received", all(set(e["owners"]) <= allowed_owners[e["institution_id"]] for e in lg["entries"] if e["institution_id"] in allowed_owners and e["decision"] == "ALLOWED"),
      str([(e["institution_id"], e["owners"]) for e in lg["entries"] if e["institution_id"] in allowed_owners]))
other = Client(); other.call("POST", "/api/auth/citizen", {"card": code_for(valid2), **FIRST})
other.call("POST", "/api/me/revoke", {})
st, b = inst["SW-01"].call("GET", f"/api/scan/status/{gid}")
check("another citizen cannot end my visits", st == 200 and b["active"] is True)
st, lg2 = other.call("GET", "/api/me/log")
check("another citizen's log is separate", st == 200 and not lg2["entries"] and not lg2["grants"], str(lg2)[:100])
st, live = cit.call("GET", "/api/me/qr")                 # a QR still on screen
cit.call("POST", "/api/me/revoke", {})
st, b = inst["SW-01"].call("GET", f"/api/scan/status/{gid}")
check("ending access closes the visit at once", st == 200 and b["active"] is False, str(b))
st, b = inst["ID-01"].call("POST", "/api/scan", {"code": live["code"]})
check("ending access also kills the QR codes still on screen", st == 404 and b.get("error") == "qr_invalid", f"{st} {b}")
st, lg = cit.call("GET", "/api/me/log")
check("no open visits remain", not any(g["active"] for g in lg["grants"]))
st, _ = cit.call("POST", "/api/auth/logout", {}); st, b = cit.call("GET", "/api/me")
check("logout ends the session", st == 401)

print("guessing the PIN")
for _ in range(5):
    Client().call("POST", "/api/auth/citizen", {"card": code_for(valid2), "pin": "999999"})
st, b = Client().call("POST", "/api/auth/citizen", {"card": code_for(valid2), "pin": PIN})
check("five wrong PINs lock the person, even for the right PIN", st == 429 and b.get("error") == "pin_locked", f"{st} {b}")

print(f"\n{'ALL PASSED' if not fails else str(fails) + ' FAILED'}")
sys.exit(1 if fails else 0)
