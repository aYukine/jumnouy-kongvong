"""Demo national-ID card payload: what the QR on a (synthetic) ID card carries.

The payload is signed with a DEMO issuer key. In production the signature would be MOI's and would
be checked through CamDX's signature-verification service; here it stands in for "the ID is real".
The demo key is not secret on purpose: the cards are synthetic.
"""
import base64
import hashlib
import hmac
import json
import os

ISSUER_KEY = os.environ.get("CHHAT_ID_ISSUER_KEY", "jomnuy-demo-issuer-key").encode()
PREFIX = "JMNY-ID1"
FIELDS = ("n", "en", "kh", "dob", "g", "iss")  # number, name EN, name KH, date of birth, gender, issue date


def _sig(raw: str) -> str:
    return hmac.new(ISSUER_KEY, raw.encode(), hashlib.sha256).hexdigest()[:32]


def encode(f: dict) -> str:
    raw = base64.urlsafe_b64encode(json.dumps({k: f.get(k) for k in FIELDS}, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("=")
    return f"{PREFIX}.{raw}.{_sig(raw)}"


def decode(code: str) -> dict | None:
    """-> the card's fields if the signature is valid, else None."""
    parts = (code or "").strip().split(".")
    if len(parts) != 3 or parts[0] != PREFIX or not hmac.compare_digest(parts[2], _sig(parts[1])):
        return None
    try:
        f = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
    except ValueError:
        return None
    return f if isinstance(f, dict) and all(k in f for k in FIELDS) else None
