"""Institutions are SEED DATA (backend/seed/institutions.json), loaded into the database at startup.

Each institute has its own code + passcode. Its TYPE (kind) decides which items it can ever receive and which
screen it gets; the citizen can only narrow that further (items they untick) for a given QR. Real deployments
would use CamDX-issued credentials instead of seeded passcodes.
"""
import hmac
import json
import os
from dataclasses import dataclass
from pathlib import Path

from . import db, security

SEED = Path(os.environ.get("CHHAT_INSTITUTIONS_SEED") or Path(__file__).resolve().parents[1] / "seed" / "institutions.json")
# kind -> the items that type of institution may receive (never more, whatever the QR says)
KIND_ITEMS = {
    "clinic":   ("HEF", "IDPOOR", "NSSF", "payment"),   # NSSF status + whether contributions are paid (status only)
    "social":   ("IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE", "shock", "identity", "payment"),
    "planning": ("IDPOOR", "shock"),
    "nssf":     ("NSSF", "payment"),
    "identity": ("identity",),
    # --- more institution types, each approved for its own slice of the other ministries' data
    "hospital": ("HEF", "IDPOOR", "NSSF", "payment", "clinical"),      # MOH: clinical summaries, appointments, referrals
    "school":   ("IDPOOR", "education", "shock"),         # MOEYS: enrolment / exam records
    "business": ("business", "shock"),                    # MOC + MEF: owned businesses, tax registration, patents
    "transport": ("vehicle",),                            # MPWT: vehicles + inspection status
    "commune":  ("residence", "civil", "lostid"),         # MOI: residence, civil records, lost-document reports
    "counter":  ("applications", "identity"),             # any front desk: applications + the evidence behind them
    "flood":    ("shock", "FAMILY_PACKAGE", "flood"),     # relief: flood shocks + active flood alerts in the area
}
LABELS = set(KIND_ITEMS)


@dataclass(frozen=True)
class Institution:
    id: str
    kind: str
    name_en: str
    name_kh: str
    ministry: str
    area_en: str = ""
    area_kh: str = ""


def seed() -> int:
    """Upsert the seed file into the database (idempotent; passcodes are stored hashed)."""
    rows = json.loads(SEED.read_text())["institutions"]
    for r in rows:
        if r["kind"] not in LABELS:
            raise ValueError(f"unknown institution kind {r['kind']!r} for {r['id']}")
        salt = os.urandom(16)
        db.upsert_institution({**{k: r.get(k, "") for k in ("id", "kind", "ministry", "name_en", "name_kh", "area_en", "area_kh")},
                               "salt": salt, "pass_hash": security.hash_pass(r["passcode"], salt)})
    return len(rows)


def _from_row(r: dict) -> Institution:
    return Institution(**{k: r[k] for k in ("id", "kind", "name_en", "name_kh", "ministry", "area_en", "area_kh")})


def get(inst_id: str) -> Institution | None:
    r = db.get_institution(inst_id)
    return _from_row(r) if r else None


def all_institutions() -> list[Institution]:
    return [_from_row(r) for r in db.list_institutions()]


def authenticate(inst_id: str, passcode: str) -> Institution | None:
    r = db.get_institution(inst_id)
    # always hash, even for an unknown id, so timing doesn't reveal which codes exist
    salt = r["salt"] if r else b"\0" * 16
    ok = hmac.compare_digest(security.hash_pass(passcode or "", salt), r["pass_hash"] if r else b"\1" * 32)
    return _from_row(r) if r and ok else None
