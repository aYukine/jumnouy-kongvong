"""Use-cases: identify a citizen from their ID card, build a person's profile, shape it per institution."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from . import camdx, card, db, security
from .access import Session
from .config import PROG_OWNER, PROGRAMMES
from . import extras, face
from .institutions import KIND_ITEMS, Institution
from .rules import best_status, priority


class AuthError(Exception):
    """Carries a stable error code the UI maps to a message."""

    def __init__(self, code: str, status: int = 401):
        super().__init__(code)
        self.code, self.status = code, status


# ---------------------------------------------------------------- identify from an ID card
def match_card(code: str) -> tuple[str, dict, list[str]]:
    """Check a scanned card against MOI records -> (person_id, card fields, matched field names).

    Raises AuthError: card_invalid (unsigned/tampered/unknown number), card_mismatch (data disagrees with MOI),
    id_lost / id_revoked / id_expired (the document's status makes it unusable for login).
    """
    f = card.decode(code)
    if not f:
        raise AuthError("card_invalid")
    want = security.norm_nid(f["n"])
    docs = camdx.list_every("/moi/open-api/v1/identity-documents", document_type="NATIONAL_ID")  # server-side only
    doc = next((d for d in docs if security.norm_nid(d["document_ref"]) == want), None)
    if not doc:
        raise AuthError("card_invalid")
    person = camdx.get(f"/moi/open-api/v1/people/{doc['person_id']}")

    checks = {
        "name_en": security.name_tokens(f["en"]) == security.name_tokens(person.get("full_name", "")),
        "name_kh": security.name_tokens(f["kh"]) == security.name_tokens(person.get("full_name_kh", "")),
        "dob": f["dob"] == person.get("dob"),
        "gender": f["g"] == person.get("gender"),
        "issued": f["iss"] == doc.get("issued_date"),
    }
    if not all(checks.values()):
        raise AuthError("card_mismatch")
    st = doc["status"]
    if st in ("LOST", "REVOKED"):
        raise AuthError("id_lost" if st == "LOST" else "id_revoked", 403)
    exp = doc.get("expired_date")
    if st == "EXPIRED" or (exp and exp < date.today().isoformat()):
        raise AuthError("id_expired", 403)
    return person["id"], f, list(checks)


def mock_face(person_id: str, gender: str) -> str:
    return face.data_uri(person_id, gender)


def require_pin(person_id: str, pin: str | None) -> None:
    """Raise unless `pin` is this person's PIN. Five wrong tries lock the person for ten minutes."""
    if security.pin_throttle.blocked(person_id):
        raise AuthError("pin_locked", 429)
    if not db.has_pin(person_id):
        raise AuthError("no_pin", 403)
    if not db.check_pin(person_id, pin or ""):
        security.pin_throttle.fail(person_id)
        raise AuthError("bad_pin", 403)
    security.pin_throttle.clear(person_id)


def login_citizen(code: str, pin: str, face_check: str | None = None) -> dict:
    """Card (signed, matches MOI, usable) + PIN. The first time, a face check (SIMULATED here) comes before setting the PIN."""
    person_id, f, _ = match_card(code)
    if db.has_pin(person_id):
        require_pin(person_id, pin)
    else:
        if face_check != "simulated":        # production: a CamDigiKey face + liveness result, verified server-side
            raise AuthError("face_required", 403)
        db.set_pin(person_id, pin)
    return {"id": person_id, "name": f["en"], "name_kh": f["kh"]}


# ---------------------------------------------------------------- profile
def _area_name(area_id: str) -> dict:
    try:
        a = camdx.get(f"/mop/open-api/v1/geo-areas/{area_id}")
        return {"id": area_id, "kh": a.get("name_kh"), "en": a.get("name_en")}
    except camdx.UpstreamError:
        return {"id": area_id, "kh": None, "en": None}


def _id_card(s: Session, person: dict) -> dict:
    """What the person's national ID card shows. Every institution type gets it, to know who is in front of them."""
    docs = camdx.list_all(f"/moi/open-api/v1/people/{s.person_id}/identity-documents")
    nid = next((d for d in docs if d["document_type"] == "NATIONAL_ID"), {})
    s.note("MOI", "identity-documents/national-id")
    return {"photo": face.data_uri(s.person_id, person.get("gender")), "number": nid.get("document_ref"), "dob": person.get("dob"),
            "gender": person.get("gender"), "issued": nid.get("issued_date"), "expires": nid.get("expired_date")}


def build_profile(s: Session, programmes: set[str] | None = None, referrals: bool = True) -> dict:
    """programmes: only these coverage programmes (None = all). referrals: also fetch referrals.
    Every record carries its identifiers and references (so a front desk can log against the right record)."""
    person_id = s.person_id
    person = camdx.get(f"/moi/open-api/v1/people/{person_id}")
    s.note("MOI", f"/moi/open-api/v1/people/{person_id}")
    out: dict = {"person": {"id": person_id, "name": person.get("full_name"), "name_kh": person.get("full_name_kh")},
                 "granted": sorted(s.granted), "card": _id_card(s, person)}

    households: list[str] = []
    if s.has("coverage") or s.has("shock"):
        field = "coverage" if s.has("coverage") else "shock"
        households = [h["household_id"] for h in s.list(field, f"/moi/open-api/v1/people/{person_id}/households")]
    out["households"] = len(households)

    def cov_task():
        recs = {r["id"]: r for r in s.list("coverage", f"/moi/open-api/v1/people/{person_id}/coverages")}
        for h in households:
            for r in s.list("coverage", f"/moi/open-api/v1/households/{h}/coverages"):
                recs[r["id"]] = r
        return list(recs.values())

    def shock_task():
        recs = {r["id"]: r for r in s.list("shock", f"/moi/open-api/v1/people/{person_id}/shock-events")}
        refs: dict = {}
        for h in households:
            for r in s.list("shock", f"/moi/open-api/v1/households/{h}/shock-events"):
                recs[r["id"]] = r
            if referrals:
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
        if programmes is not None:
            cov = [r for r in cov if r["programme_code"] in programmes]
        for code in sorted({r["programme_code"] for r in cov}):
            s.note(PROG_OWNER.get(code, "?"), f"coverage/{code}")
        out["coverage"] = {}
        for p in (c for c in PROGRAMMES if programmes is None or c in programmes):
            d = best_status([r for r in cov if r["programme_code"] == p])
            d["owner"] = PROG_OWNER[p]
            if d.get("record"):
                rec = next(r for r in cov if r["id"] == d["record"])
                d.update({"program_record_ref": rec.get("program_record_ref"), "assessed_on": rec.get("assessed_on"), "basis": rec.get("basis")})
            out["coverage"][p] = d
    if shocks is not None:
        if shocks:
            s.note("MOSVY", "shock-events")
        if refs:
            s.note("MOSVY", "social-referrals")
        shocks.sort(key=lambda x: x["occurred_on"], reverse=True)
        out["shocks"] = [{"id": x["id"], "type": x["event_type"], "date": x["occurred_on"], "area_id": x["area_id"], "source_ref": x.get("source_ref")} for x in shocks]
        out["referrals"] = [{"id": r["id"], "status": r["status"], "priority": r["priority"], "shock_event_id": r.get("shock_event_id")} for r in refs]
        if shocks:
            out["area"] = _area_name(shocks[0]["area_id"])
    if docs is not None:
        s.note("MOI", "identity-documents")
        out["identity"] = {"person_status": person.get("identity_status"),
                           "docs": [{"type": d["document_type"], "status": d["status"], "id": d["id"], "document_ref": d.get("document_ref"),
                                    "issued_date": d.get("issued_date"), "expired_date": d.get("expired_date")} for d in docs]}
    if pays is not None:
        if pays:
            s.note("MLVT", "payment-statuses")
        out["payments"] = [{"program": p["program"], "status": p["status"], "id": p["id"], "amount": p["amount"], "currency": p["currency"], "payment_ref": p["payment_ref"]} for p in pays]

    return out


def requested_items(inst: Institution) -> list[str]:
    """What the citizen is asked to approve: the type's items, plus what the richer office types also get."""
    extra = ["referrals", "households"] if inst.kind in ("social", "planning") else []
    return ["card", *KIND_ITEMS[inst.kind], *extra, *(["priority"] if inst.kind == "social" else [])]


# ---------------------------------------------------------------- what a scan returns: decided by the institution's TYPE (government-approved)
def shared_view(inst: Institution, person_id: str, grant: dict) -> dict:
    """Exactly the items this TYPE of institution is approved to receive. Nothing else is fetched, logged as read, or returned."""
    allowed = set(KIND_ITEMS[inst.kind])
    progs = allowed & set(PROGRAMMES)
    core = {"shock", "identity", "payment"} & allowed
    more = allowed & set(extras.FETCHERS)                  # education, clinical, vehicle, residence, civil, lostid, business, applications, flood
    fields = ({"coverage"} if progs else set()) | core | more
    rich = inst.kind in ("social", "planning")          # these two also see referrals + household count
    sess = Session(person_id, inst.id, "shared-qr", fields, grant["id"])
    prof = build_profile(sess, programmes=progs, referrals=rich)
    out: dict = {"kind": inst.kind, "items": sorted(allowed), "person": {"id": grant["id"], "name": prof["person"]["name"], "name_kh": prof["person"]["name_kh"]}, "card": prof["card"]}
    for k in ("coverage", "shocks", "area", "identity", "payments") + (("referrals",) if rich else ()):
        if k in prof:
            out[k] = prof[k]
    out.update(extras.fetch(sess, more, {"shocks": prof.get("shocks"), "area": prof.get("area")}))   # the type's extra sections
    if rich:
        out["households"] = prof["households"]
    if inst.kind == "social":
        score, level = priority(out)
        if score is not None:
            out["score"], out["level"] = score, level
    return out


def self_extras(person_id: str) -> dict:
    """The citizen's OWN extra data (applications, health record, residence, ...). Not logged: they are the data subject."""
    s = Session.self_view(person_id)
    raw = s.list("shock", f"/moi/open-api/v1/people/{person_id}/shock-events")
    shocks = sorted(({"type": x["event_type"], "area_id": x["area_id"], "date": x["occurred_on"]} for x in raw), key=lambda x: x["date"], reverse=True)
    area = _area_name(shocks[0]["area_id"]) if shocks else None
    return extras.fetch(s, set(extras.FETCHERS), {"shocks": shocks, "area": area})
