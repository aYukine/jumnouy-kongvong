"""Read-only client for the CamDX sandbox API.

Goes through the real `curl` binary (token on stdin, never in argv/logs): the API's
edge rejects some default library clients, and curl is the client the docs use.
A short in-memory TTL cache avoids hammering the sandbox; nothing is written to disk.
"""
import json
import subprocess
import threading
import time
import urllib.parse

from .config import settings

_cache: dict[str, tuple[float, dict]] = {}
_lock = threading.Lock()


class UpstreamError(Exception):
    pass


def get(path: str, **params) -> dict:
    qs = urllib.parse.urlencode(params, safe="[],:")
    url = f"{settings.camdx_base}{path}" + (f"?{qs}" if qs else "")
    now = time.time()
    with _lock:
        hit = _cache.get(url)
        if hit and now - hit[0] < settings.cache_ttl:
            return hit[1]
    cfg = f'header = "Authorization: Bearer {settings.token}"\nurl = "{url}"\n'
    p = subprocess.run(
        ["curl", "-sS", "-g", "--max-time", "25", "-K", "-", "-w", "\n%{http_code}"],
        input=cfg, capture_output=True, text=True,
    )
    if p.returncode != 0:
        raise UpstreamError(p.stderr.strip() or "network error")
    body, _, code = p.stdout.rpartition("\n")
    if code != "200":
        raise UpstreamError(f"{code} {path}")
    data = json.loads(body)
    with _lock:
        _cache[url] = (now, data)
    return data


def list_all(path: str, **params) -> list[dict]:
    """First page (limit 100) of a LIST/LINK route."""
    return get(path, limit=100, **params)["items"]


def list_every(path: str, **params) -> list[dict]:
    """Every page of a LIST route."""
    items, offset = [], 0
    while True:
        page = get(path, limit=100, offset=offset, **params)
        items += page["items"]
        offset += 100
        if offset >= page["total"]:
            return items
