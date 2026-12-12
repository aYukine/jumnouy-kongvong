"""Scoped access. No grant, no query: every ministry call goes through a Session.

- citizen self-view: the data subject reads their own record (everything, not logged).
- institution: only the fields in the visit grant created by scanning the citizen's QR, and every read is logged.
"""
import uuid

from . import camdx, db
from .config import ALL_FIELDS


class Denied(Exception):
    """The needed field was not granted."""


class Session:
    def __init__(self, person_id: str, actor: str, purpose: str, granted: set[str], grant_id: str | None = None, silent: bool = False):
        self.person_id, self.actor, self.purpose = person_id, actor, purpose
        self.granted, self.grant_id, self.silent = set(granted), grant_id, silent
        self.request_id = uuid.uuid4().hex[:10]

    @classmethod
    def self_view(cls, person_id: str) -> "Session":
        return cls(person_id, "citizen", "self-view", set(ALL_FIELDS), silent=True)

    def has(self, field: str) -> bool:
        return field in self.granted

    def note(self, owner: str, route: str) -> None:
        """Log that data owned by `owner` was read (LINK routes hide the true source)."""
        if not self.silent:
            db.log_access(self.person_id, self.request_id, self.actor, self.purpose, self.grant_id, owner, route, "ALLOWED")

    def deny(self, what: str) -> None:
        if not self.silent:
            db.log_access(self.person_id, self.request_id, self.actor, self.purpose, None, None, what, "DENIED")

    def get(self, field: str, path: str, **params) -> dict:
        if not self.has(field):
            raise Denied(field)
        self.note(path.split("/")[1].upper(), path)
        return camdx.get(path, **params)

    def list(self, field: str, path: str, **params) -> list[dict]:
        if not self.has(field):
            raise Denied(field)
        self.note(path.split("/")[1].upper(), path)
        return camdx.list_all(path, **params)
