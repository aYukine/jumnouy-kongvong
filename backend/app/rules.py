"""Our own SUGGESTIONS (never official decisions). These rules are app assumptions."""
from datetime import date

from .config import PROGRAMMES


def best_status(records: list[dict]) -> dict:
    """Pick the strongest status among coverage records for one programme."""
    today = date.today().isoformat()
    ranked = []
    for r in records:
        st, vu = r["status"], r.get("valid_until")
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


WEIGHTS = {"IDPOOR": 30, "HEF": 20, "NSSF": 15, "FAMILY_PACKAGE": 10}
RAW_MAX = 115  # 75 programmes + 15 id + 10 recency + 15 delivery gap


def suggest(p: dict) -> tuple[list[dict], int | None, str | None]:
    """Suggestions from the items present in `p` only. The score exists only when all four programmes are present."""
    cov = p.get("coverage") or {}
    shocks = p.get("shocks") or []
    hints: list[dict] = []
    score = 0.0

    def st(code: str) -> str | None:
        return (cov.get(code) or {}).get("status")

    def active(code: str) -> bool:
        return st(code) == "ELIGIBLE"

    complete = all(c in cov for c in WEIGHTS)
    shock_types = [x["type"] for x in shocks]
    top_shock = shock_types[0] if shock_types else None

    if complete:
        for code, w in WEIGHTS.items():
            if st(code) == "PENDING":
                score += w * 0.6  # already in process: less urgent than nothing
            elif st(code) != "ELIGIBLE":
                score += w
    if shocks:
        if "IDPOOR" in cov and not active("IDPOOR") and st("IDPOOR") != "PENDING":
            hints.append({"code": "idpoor_review", "level": "high", "shock": top_shock})
        if st("IDPOOR") == "PENDING":
            hints.append({"code": "idpoor_followup", "level": "mid", "shock": top_shock})
        if "FAMILY_PACKAGE" in cov and not active("FAMILY_PACKAGE"):
            hints.append({"code": "family_pkg", "level": "mid", "shock": top_shock})
    if "IDPOOR" in cov and "HEF" in cov and active("IDPOOR") and not active("HEF"):
        hints.append({"code": "hef_link", "level": "mid"})
    payments = p.get("payments") or []
    if "NSSF" in cov and not active("NSSF") and ("JOB_LOSS" in shock_types or any(x["status"] in ("FAILED", "PENDING") for x in payments)):
        hints.append({"code": "nssf_gap", "level": "mid"})
    if complete and any(r["status"] in ("APPROVED", "REFERRED") for r in p.get("referrals") or []) and not any(active(c) for c in PROGRAMMES):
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
            days = (date.today() - date.fromisoformat(shocks[0]["date"])).days
            score += 10 * max(0.0, 1 - days / 180)
        except ValueError:
            pass

    order = {"high": 0, "mid": 1, "low": 2}
    hints.sort(key=lambda h: order[h["level"]])
    if not complete:
        return hints, None, None
    final = round(score * 100 / RAW_MAX)
    return hints, final, "high" if final >= 60 else "mid" if final >= 30 else "low"
