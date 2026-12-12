"""Extra data sections an institution TYPE may be approved to receive (beyond coverage/shocks/ID/payments).

Each section reads only through the scoped Session, so it is gated and audited exactly like the core ones. Every fetcher
returns {key: value}; nothing here runs unless the institution's type includes that item.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from . import camdx
from .access import Session

MOI = "/moi/open-api/v1"
SERVICE_OWNERS = ("moi", "mosvy", "moc", "moeys", "mpwt")
# application evidence type -> where that record lives
EVIDENCE_ROUTE = {
    "BirthNotice": ("moh", "birth-notices"), "Residence": ("moi", "residences"), "LostReport": ("moi", "lost-reports"),
    "SocialReferral": ("mosvy", "social-referrals"), "Organization": ("moc", "organizations"),
    "EducationRecord": ("moeys", "education-records"), "Vehicle": ("mpwt", "vehicles"),
}
COVERAGE_OWNERS = ("mop", "moh", "mlvt", "mosvy")


def _education(s: Session, pid: str, ctx: dict) -> dict:
    recs = s.list("education", f"{MOI}/people/{pid}/education-records")
    s.note("MOEYS", "education-records")
    return {"education": [{"id": r["id"], "exam_ref": r.get("exam_ref"), "type": r["record_type"], "year": r["academic_year"], "result": r["result"], "grade": r.get("grade")} for r in recs]}


def _clinical(s: Session, pid: str, ctx: dict) -> dict:
    sums = s.list("clinical", f"{MOI}/people/{pid}/clinical-summaries")
    apps = s.list("clinical", f"{MOI}/people/{pid}/appointments")
    refs = s.list("clinical", f"{MOI}/people/{pid}/referrals")
    s.note("MOH", "clinical-summaries")
    return {"clinical": {
        "summaries": [{"id": x["id"], "facility_id": x.get("facility_id"), "date": x["record_date"], "vaccination": x.get("vaccination_summary"), "allergies": x.get("allergies"),
                       "blood_group": x.get("blood_group"), "follow_up_on": x.get("follow_up_on")} for x in sums],
        "appointments": [{"id": a["id"], "facility_id": a.get("facility_id"), "time": a["appointment_time"], "status": a["status"]} for a in apps],
        "referrals": [{"id": r["id"], "clinical_summary_id": r.get("clinical_summary_id"), "status": r["status"]} for r in refs]}}


def _vehicle(s: Session, pid: str, ctx: dict) -> dict:
    vs = s.list("vehicle", f"{MOI}/people/{pid}/vehicles")
    s.note("MPWT", "vehicles")
    return {"vehicles": [{"id": v["id"], "registration_ref": v.get("registration_ref"), "vin": v.get("vin_number"), "type": v["vehicle_type"], "status": v["status"], "plate": v.get("plate_number"), "brand": v.get("brand"), "model": v.get("model"),
                          "inspection": v.get("inspection_status"), "inspection_expires": v.get("inspection_expired_date")} for v in vs]}


def _residence(s: Session, pid: str, ctx: dict) -> dict:
    rs = s.list("residence", f"{MOI}/people/{pid}/residences")
    s.note("MOI", "residences")
    areas = {}
    for r in rs:
        a = r["area_id"]
        if a not in areas:
            try:
                g = camdx.get(f"/mop/open-api/v1/geo-areas/{a}"); areas[a] = {"id": a, "kh": g.get("name_kh"), "en": g.get("name_en")}
            except camdx.UpstreamError:
                areas[a] = {"id": a}
    return {"residences": [{"id": r["id"], "household_id": r.get("household_id"), "status": r["status"], "since": r["valid_from"], "until": r.get("valid_to"), "area": areas[r["area_id"]]} for r in rs]}


def _civil(s: Session, pid: str, ctx: dict) -> dict:
    recs = s.list("civil", f"{MOI}/people/{pid}/civil-records")
    births = s.list("civil", f"{MOI}/people/{pid}/birth-notices")
    s.note("MOH", "birth-notices")
    return {"civil": {"records": [{"id": r["id"], "certificate_ref": r.get("certificate_ref"), "type": r["record_type"], "status": r["status"], "registered_on": r.get("registered_on")} for r in recs],
                      "births": [{"id": b["id"], "birth_date": b["birth_date"], "status": b["status"]} for b in births]}}


def _lostid(s: Session, pid: str, ctx: dict) -> dict:
    lr = s.list("lostid", f"{MOI}/people/{pid}/lost-reports")
    return {"lostid": [{"id": x["id"], "document_id": x.get("document_id"), "status": x["status"], "reported_at": x["reported_at"][:10]} for x in lr]}


def _business(s: Session, pid: str, ctx: dict) -> dict:
    orgs = s.list("business", f"{MOI}/people/{pid}/organizations")
    out = []
    for o in orgs:
        tax = s.list("business", f"/moc/open-api/v1/organizations/{o['id']}/tax-registrations")
        pat = s.list("business", f"/moc/open-api/v1/organizations/{o['id']}/patents")
        act = (o.get("main_business_activity") or {})
        out.append({"id": o["id"], "registration": o.get("company_registration_number"), "name": o["legal_name"], "status": o["status"],
                    "activity_en": act.get("description_en"), "activity_kh": act.get("description_kh"),
                    "tax": [{"id": t["id"], "tin": t.get("tin"), "status": t["status"]} for t in tax],
                    "patents": [{"id": p["id"], "tin": p.get("tin"), "year": p["patent_year"], "status": p["status"], "valid_until": p["valid_until"]} for p in pat]})
    s.note("MOC", "organizations"); s.note("MEF", "tax-registrations")
    return {"business": out}


def _service_defs() -> dict[str, dict]:
    defs: dict[str, dict] = {}
    for o in SERVICE_OWNERS:
        for d in camdx.list_all(f"/{o}/open-api/v1/service-definitions"):
            defs[d["id"]] = {"name": d["service_name"], "type": d["service_type"]}
    return defs


def _record_exists(rtype: str, rid: str) -> bool | None:
    try:
        if rtype in EVIDENCE_ROUTE:
            o, route = EVIDENCE_ROUTE[rtype]
            camdx.get(f"/{o}/open-api/v1/{route}/{rid}")
            return True
        if rtype == "Coverage":
            for o in COVERAGE_OWNERS:
                try:
                    camdx.get(f"/{o}/open-api/v1/coverages/{rid}")
                    return True
                except camdx.UpstreamError:
                    continue
            return False
    except camdx.UpstreamError:
        return False
    return None


def _applications(s: Session, pid: str, ctx: dict) -> dict:
    apps = s.list("applications", f"{MOI}/people/{pid}/service-applications")
    defs = _service_defs()
    s.note("MOI", "service-applications")
    out = []
    for a in apps:
        d = defs.get(a["service_id"], {})
        ev = None
        if a.get("related_record_type") and a.get("related_record_id"):
            ev = {"type": a["related_record_type"], "found": _record_exists(a["related_record_type"], a["related_record_id"])}
        out.append({"id": a["id"], "service_id": a["service_id"], "related_record_id": a.get("related_record_id"), "service": d.get("name", a["service_id"]), "type": d.get("type", "OTHER"), "status": a["status"], "submitted_at": a["submitted_at"][:10], "evidence": ev})
    out.sort(key=lambda x: x["submitted_at"], reverse=True)
    return {"applications": out}


def _flood(s: Session, pid: str, ctx: dict) -> dict:
    """Is this person's area under an active flood alert / incident? (area comes from their shock event)"""
    shocks = [x for x in (ctx.get("shocks") or []) if x["type"] == "FLOOD"] or (ctx.get("shocks") or [])
    if not shocks:
        return {"flood": {"area": None, "alerts": [], "incidents": [], "hit": False}}
    aid = shocks[0]["area_id"]
    s.note("MOP", "geo-areas")
    alerts = [a for a in camdx.list_all(f"/mop/open-api/v1/geo-areas/{aid}/public-alerts") if a["alert_type"] == "FLOOD" and a["status"] == "ACTIVE"]
    incs = [i for i in camdx.list_all(f"/mop/open-api/v1/geo-areas/{aid}/incidents") if i["incident_type"] == "FLOOD" and i["status"] != "RESOLVED"]
    s.note("MPWT", "public-alerts")
    area = ctx.get("area") or {"id": aid}
    return {"flood": {"area": area, "hit": any(x["type"] == "FLOOD" for x in ctx["shocks"]),
                      "alerts": [{"id": a["id"], "title": a["title"], "severity": a["severity"], "starts_at": a["starts_at"][:10]} for a in alerts],
                      "incidents": [{"id": i["id"], "status": i["status"], "severity": i["severity"]} for i in incs]}}


FETCHERS = {"education": _education, "clinical": _clinical, "vehicle": _vehicle, "residence": _residence, "civil": _civil,
            "lostid": _lostid, "business": _business, "applications": _applications, "flood": _flood}


def fetch(s: Session, wanted: set[str], ctx: dict) -> dict:
    """Run the fetchers for the extra fields in `wanted` (only those the session was granted), in parallel."""
    todo = [f for f in FETCHERS if f in wanted and s.has(f)]
    out: dict = {}
    if not todo:
        return out
    with ThreadPoolExecutor(min(6, len(todo))) as ex:
        for part in ex.map(lambda f: FETCHERS[f](s, s.person_id, ctx), todo):
            out.update(part)
    return out


def _today() -> str:
    return date.today().isoformat()
