"""Consent-gated access. No consent, no query: every ministry call goes through a Session."""
import uuid

from . import camdx, db


class Denied(Exception):
    """Raised when the person has not consented to the needed fields."""


class Session:
    """One logical request (e.g. 'clinic checks Dara'). Gated by consent, logged to the audit trail."""

    def __init__(self, person_id: str, actor: str, purpose: str, needs: list[str]):
        self.person_id, self.actor, self.purpose = person_id, actor, purpose
        self.request_id = uuid.uuid4().hex[:10]
        self.consents = db.active_consents(person_id)
        self.granted = {f for c in self.consents for f in c["fields"]}
        missing = [f for f in needs if f not in self.granted]
        if missing:
            db.log_access(person_id, self.request_id, actor, purpose, None, None, ",".join(missing), "DENIED")
            raise Denied(",".join(missing))
        self.consent_id = self.consents[0]["id"] if self.consents else None

    def has(self, field: str) -> bool:
        return field in self.granted

    def note(self, owner: str, route: str) -> None:
        """Log that data owned by `owner` was read (LINK routes hide the true source)."""
        db.log_access(self.person_id, self.request_id, self.actor, self.purpose, self.consent_id, owner, route, "ALLOWED")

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
