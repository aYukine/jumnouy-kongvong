"""Institutions are SEED DATA (backend/seed/institutions.json), loaded into the database at startup.

Each institute has its own code + passcode. The kind is only a label for the UI: what an institution can
see is decided by the CITIZEN, per QR (see the shares table). Real deployments would use CamDX-issued
credentials instead of seeded passcodes.
"""
import hmac
import json
import os
from dataclasses import dataclass
from pathlib import Path

from . import db, security

SEED = Path(os.environ.get("CHHAT_INSTITUTIONS_SEED") or Path(__file__).resolve().parents[1] / "seed" / "institutions.json")
LABELS = {"clinic", "social", "planning", "nssf", "identity"}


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
