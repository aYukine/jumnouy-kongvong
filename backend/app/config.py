"""Settings. Everything comes from the environment (run.sh sets it per mode)."""
import os
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _load_token() -> str:
    env = ROOT / ".env"
    if env.is_file():
        for line in env.read_text().splitlines():
            line = line.strip()
            if line.startswith("CAMDX_TOKEN"):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    token = os.environ.get("CAMDX_TOKEN")
    if not token:
        sys.exit("CAMDX_TOKEN missing (put it in .env or the environment)")
    return token


@dataclass(frozen=True)
class Settings:
    mode: str = os.environ.get("CHHAT_MODE", "dev")  # dev | deploy
    db_path: Path = Path(os.environ.get("CHHAT_DB") or ROOT / "data" / "app.db")
    dist_dir: Path = Path(os.environ.get("CHHAT_DIST") or ROOT / "frontend" / "dist")
    camdx_base: str = "https://sbh-api.tsc.gov.kh"
    cache_ttl: int = 120
    token: str = ""


settings = Settings(token=_load_token())

PROGRAMMES = ("IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE")
PROG_OWNER = {"IDPOOR": "MOP", "HEF": "MOH", "NSSF": "MLVT", "FAMILY_PACKAGE": "MOSVY"}
FIELDS = ("coverage", "shock", "identity", "payment")
EXTRA_FIELDS = ("education", "clinical", "vehicle", "residence", "civil", "lostid", "business", "applications", "flood")
ALL_FIELDS = FIELDS + EXTRA_FIELDS   # what a citizen may read about themselves
