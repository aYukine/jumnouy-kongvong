"""Sessions, QR tokens' signing, input normalisation, and a tiny login throttle."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import unicodedata

from .config import settings


def _load_secret() -> bytes:
    env = os.environ.get("CHHAT_SECRET")
    if env:
        return env.encode()
    f = settings.db_path.parent / "secret.key"
    if f.exists():
        return f.read_bytes()
    f.parent.mkdir(parents=True, exist_ok=True)
    key = secrets.token_bytes(32)
    f.write_bytes(key)
    f.chmod(0o600)
    return key


SECRET = _load_secret()


# ---------------------------------------------------------------- signed session tokens (cookie)
def sign(payload: dict, ttl: int) -> str:
    body = dict(payload, exp=int(time.time()) + ttl)
    raw = base64.urlsafe_b64encode(json.dumps(body, separators=(",", ":")).encode()).decode().rstrip("=")
    return f"{raw}.{hmac.new(SECRET, raw.encode(), 'sha256').hexdigest()[:40]}"


def verify(token: str | None) -> dict | None:
    if not token or "." not in token:
        return None
    raw, sig = token.rsplit(".", 1)
    if not hmac.compare_digest(sig, hmac.new(SECRET, raw.encode(), "sha256").hexdigest()[:40]):
        return None
    try:
        body = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
    except ValueError:
        return None
    return body if body.get("exp", 0) > time.time() else None


def new_token() -> str:
    return secrets.token_urlsafe(18)


# ---------------------------------------------------------------- normalisation
def norm_nid(raw: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (raw or "").upper())


def name_tokens(raw: str) -> frozenset[str]:
    s = unicodedata.normalize("NFC", raw or "").replace("​", "").lower()
    return frozenset(t for t in re.split(r"\s+", s) if t)


# ---------------------------------------------------------------- passcodes
def hash_pass(passcode: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", passcode.encode(), salt, 120_000)


# ---------------------------------------------------------------- throttle (in-memory; per process)
class Throttle:
    def __init__(self, limit: int, window: int):
        self.limit, self.window, self.hits, self.lock = limit, window, {}, threading.Lock()

    def blocked(self, key: str) -> bool:
        now = time.time()
        with self.lock:
            self.hits[key] = [t for t in self.hits.get(key, []) if now - t < self.window]
            return len(self.hits[key]) >= self.limit

    def fail(self, key: str) -> None:
        with self.lock:
            self.hits.setdefault(key, []).append(time.time())

    def clear(self, key: str) -> None:
        with self.lock:
            self.hits.pop(key, None)


# failed sign-in / card checks per client per 10 min (dev relaxes it so tests can try many bad cards)
login_throttle = Throttle(limit=int(os.environ.get("CHHAT_LOGIN_LIMIT", "6")), window=600)
pin_throttle = Throttle(limit=5, window=600)   # wrong PINs per PERSON, whatever device they come from
