"""Derived values computed from sandbox records. (There are no recommendations: the app shows data, it does not advise.)"""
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


def priority(p: dict) -> tuple[int | None, str | None]:
    """The priority score (0-100) and its level. Only defined when all four programmes are present in `p`.
    Points: missing programmes (pending counts 60%), a lost/expired ID (+15), approved help that has not arrived (+15),
    a recent shock (up to +10, fading over 180 days)."""
    cov = p.get("coverage") or {}
    if not all(c in cov for c in WEIGHTS):
        return None, None

    def st(code: str) -> str | None:
        return (cov.get(code) or {}).get("status")

    score = 0.0
    for code, w in WEIGHTS.items():
        if st(code) == "PENDING":
            score += w * 0.6  # already in process: less urgent than nothing
        elif st(code) != "ELIGIBLE":
            score += w
    if any(r["status"] in ("APPROVED", "REFERRED") for r in p.get("referrals") or []) and not any(st(c) == "ELIGIBLE" for c in PROGRAMMES):
        score += 15
    ident = p.get("identity")
    if ident and ([d for d in ident["docs"] if d["status"] in ("LOST", "EXPIRED", "REVOKED")] or ident["person_status"] not in (None, "VERIFIED")):
        score += 15
    shocks = p.get("shocks") or []
    if shocks:
        try:
            days = (date.today() - date.fromisoformat(shocks[0]["date"])).days
            score += 10 * max(0.0, 1 - days / 180)
        except ValueError:
            pass
    final = round(score * 100 / RAW_MAX)
    return final, "high" if final >= 60 else "mid" if final >= 30 else "low"
