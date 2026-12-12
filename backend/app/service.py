"""Use-cases: build a person's profile, the case list, the demo directory."""
from concurrent.futures import ThreadPoolExecutor

from . import camdx, db
from .access import Denied, Session
from .config import FIELDS, PROG_OWNER, PROGRAMMES
from .rules import best_status, suggest


def _area_name(area_id: str) -> dict:
    try:
        a = camdx.get(f"/mop/open-api/v1/geo-areas/{area_id}")
        return {"id": area_id, "kh": a.get("name_kh"), "en": a.get("name_en")}
    except camdx.UpstreamError:
        return {"id": area_id, "kh": None, "en": None}


def build_profile(person_id: str, actor: str, purpose: str, needs: list[str]) -> dict:
    s = Session(person_id, actor, purpose, needs)
    person = camdx.get(f"/moi/open-api/v1/people/{person_id}")  # name only
    s.note("MOI", f"/moi/open-api/v1/people/{person_id}")

    out: dict = {
        "person": {"id": person_id, "name": person.get("full_name"), "name_kh": person.get("full_name_kh")},
        "granted": sorted(s.granted),
        "consent": {"id": s.consent_id,
                    "expires_at": s.consents[0]["expires_at"] if s.consents else None,
                    "mode": s.consents[0]["mode"] if s.consents else None},
    }

    households: list[str] = []
    if s.has("coverage") or s.has("shock"):
        field = "coverage" if s.has("coverage") else "shock"
        households = [h["household_id"] for h in s.list(field, f"/moi/open-api/v1/people/{person_id}/households")]
    out["households"] = households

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
            out["area"] = _area_name(shocks[0]["area_id"])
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


def directory() -> list[dict]:
    """Mock CamDigiKey sign-in list (demo only): people who have a shock event."""
    seen: dict[str, str] = {}
    for x in camdx.list_all("/mosvy/open-api/v1/shock-events"):
        seen.setdefault(x["person_id"], x["event_type"])
    people = {p["id"]: p for p in camdx.list_every("/moi/open-api/v1/people")}
    out = [{"id": pid, "name": people.get(pid, {}).get("full_name"),
            "name_kh": people.get(pid, {}).get("full_name_kh"), "event": ev} for pid, ev in seen.items()]
    out.sort(key=lambda r: r["id"])
    return out


def cases() -> list[dict]:
    def one(pid: str):
        try:
            return build_profile(pid, "caseworker", "screening", ["coverage", "shock"])
        except (Denied, camdx.UpstreamError):
            return None

    with ThreadPoolExecutor(6) as ex:
        res = [r for r in ex.map(one, db.consenting_people()) if r]
    res.sort(key=lambda r: (-r["score"], r["person"]["id"]))
    return res


def seed_demo() -> int:
    n = 0
    for r in directory():
        if not db.active_consents(r["id"]):
            db.create_consent(r["id"], "assisted", "screening", list(FIELDS), 90)
            n += 1
    return n
