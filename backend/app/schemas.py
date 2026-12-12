"""Request/response models (the API contract; also what /api/docs shows)."""
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

FieldName = Literal["coverage", "shock", "identity", "payment"]
Level = Literal["high", "mid", "low"]
Kind = Literal["clinic", "social", "planning", "nssf", "identity"]  # a label for the UI only


# ---------------------------------------------------------------- auth
class CardIn(BaseModel):
    card: Annotated[str, StringConstraints(min_length=10, max_length=2000)]


class CardOut(BaseModel):
    name: str
    name_kh: str
    number: str                 # masked, e.g. DOC-••83
    verified: list[str]         # which card fields matched government records


class InstitutionLoginIn(BaseModel):
    institution_id: Annotated[str, StringConstraints(max_length=16)]
    passcode: Annotated[str, StringConstraints(max_length=100)]


class Person(BaseModel):
    id: str
    name: str | None = None
    name_kh: str | None = None


class InstitutionOut(BaseModel):
    id: str
    kind: Kind
    name_en: str
    name_kh: str
    ministry: str
    area_en: str = ""
    area_kh: str = ""


class SessionOut(BaseModel):
    role: Literal["citizen", "institution"] | None = None
    person: Person | None = None
    institution: InstitutionOut | None = None


class OkOut(BaseModel):
    ok: bool = True


# ---------------------------------------------------------------- profile pieces
class ProgStatus(BaseModel):
    status: str
    owner: str
    valid_until: str | None = None
    record: str | None = None
    scope: str | None = None


class Shock(BaseModel):
    id: str
    type: str
    date: str
    area_id: str


class Referral(BaseModel):
    status: str
    priority: str


class Area(BaseModel):
    id: str
    kh: str | None = None
    en: str | None = None


class Doc(BaseModel):
    type: str
    status: str


class Identity(BaseModel):
    person_status: str | None = None
    docs: list[Doc]


class Payment(BaseModel):
    program: str
    status: str


class Hint(BaseModel):
    code: str
    level: Level
    shock: str | None = None


class Profile(BaseModel):
    """A citizen's own record (everything)."""
    person: Person
    granted: list[str]
    households: int = 0
    coverage: dict[str, ProgStatus] | None = None
    shocks: list[Shock] | None = None
    referrals: list[Referral] | None = None
    area: Area | None = None
    identity: Identity | None = None
    payments: list[Payment] | None = None
    hints: list[Hint]
    score: int
    level: Level


# ---------------------------------------------------------------- shares: the citizen chooses what to show
ItemName = Literal["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE", "shock", "identity", "payment"]


class CreateShareIn(BaseModel):
    items: Annotated[list[ItemName], Field(min_length=1, max_length=7)]
    minutes: Literal[5, 15, 60] = 15


class BoundTo(BaseModel):
    id: str
    name_en: str
    name_kh: str
    kind: Kind | None = None


class ShareOut(BaseModel):
    id: str
    code: str | None = None          # the QR content; only while the share is active
    items: list[str]
    created_at: str
    expires_at: str
    active: bool
    bound_to: BoundTo | None = None  # the institution that scanned it first


class ScanIn(BaseModel):
    code: Annotated[str, StringConstraints(min_length=4, max_length=200)]


class ScanOut(BaseModel):
    """Exactly what the citizen chose to show, and nothing else. `share.expires_at` is the QR's lifeline."""
    institution: InstitutionOut
    share: dict
    person: Person
    coverage: dict[str, ProgStatus] | None = None
    shocks: list[Shock] | None = None
    area: Area | None = None
    identity: Identity | None = None
    payments: list[Payment] | None = None


class ScanStatus(BaseModel):
    active: bool
    expires_at: str


# ---------------------------------------------------------------- citizen: log
class LogEntry(BaseModel):
    ts: str
    institution_id: str
    kind: Kind | None = None
    name_en: str
    name_kh: str
    purpose: str
    owners: list[str]
    decision: str
    calls: int


class LogOut(BaseModel):
    entries: list[LogEntry]
