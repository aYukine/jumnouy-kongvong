"""Request/response models (the API contract; also what /api/docs shows)."""
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints

FieldName = Literal["coverage", "shock", "identity", "payment"]
Level = Literal["high", "mid", "low"]
Kind = Literal["clinic", "social", "planning", "nssf", "identity", "hospital", "school", "business", "transport", "commune", "counter", "flood"]  # decides what the institution receives


# ---------------------------------------------------------------- auth
class CardIn(BaseModel):
    card: Annotated[str, StringConstraints(min_length=10, max_length=2000)]


Pin = Annotated[str, StringConstraints(pattern=r"^\d{6}$")]


class CitizenIn(CardIn):
    pin: Pin
    face: str | None = None     # "simulated" on the first sign-in (mock face check)


class CardOut(BaseModel):
    name: str
    name_kh: str
    number: str                 # masked, e.g. DOC-••83
    verified: list[str]         # which card fields matched government records
    has_pin: bool
    photo: str                  # MOCK face for this card, used by the simulated face check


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
    # only for the institution that needs them to make a record (NSSF office)
    program_record_ref: str | None = None
    assessed_on: str | None = None
    basis: str | None = None


class Shock(BaseModel):
    id: str
    type: str
    date: str
    area_id: str
    source_ref: str | None = None


class Referral(BaseModel):
    status: str
    priority: str
    id: str | None = None
    shock_event_id: str | None = None


class Area(BaseModel):
    id: str
    kh: str | None = None
    en: str | None = None


class Doc(BaseModel):
    type: str
    status: str
    id: str | None = None
    document_ref: str | None = None
    issued_date: str | None = None
    expired_date: str | None = None


class Identity(BaseModel):
    person_status: str | None = None
    docs: list[Doc]


class Payment(BaseModel):
    program: str
    status: str
    id: str | None = None
    amount: str | None = None
    currency: str | None = None
    payment_ref: str | None = None


class IdCard(BaseModel):
    """What is printed on the national ID card. `photo` is a MOCK drawing (data URI)."""
    photo: str
    number: str | None = None
    dob: str | None = None
    gender: str | None = None
    issued: str | None = None
    expires: str | None = None


class Profile(BaseModel):
    """A citizen's own record (everything)."""
    person: Person
    granted: list[str]
    households: int = 0
    card: IdCard | None = None
    coverage: dict[str, ProgStatus] | None = None
    shocks: list[Shock] | None = None
    referrals: list[Referral] | None = None
    area: Area | None = None
    identity: Identity | None = None
    payments: list[Payment] | None = None


# ---------------------------------------------------------------- the rotating QR
class QrOut(BaseModel):
    code: str
    ttl: int


class ScanIn(BaseModel):
    code: Annotated[str, StringConstraints(min_length=4, max_length=200)]


class Sections(BaseModel):
    """Sections beyond coverage/shocks/ID/payments (see extras.py). A citizen gets all of them; an institution only those its type is approved for."""
    education: list[dict[str, Any]] | None = None
    clinical: dict[str, Any] | None = None
    business: list[dict[str, Any]] | None = None
    vehicles: list[dict[str, Any]] | None = None
    residences: list[dict[str, Any]] | None = None
    civil: dict[str, Any] | None = None
    lostid: list[dict[str, Any]] | None = None
    applications: list[dict[str, Any]] | None = None
    flood: dict[str, Any] | None = None


class MoreOut(Sections):
    """The citizen's own extra data."""


class ScanOut(Sections):
    """What this TYPE of institution is approved to see. `share.expires_at` is the end of the visit window (the lifeline)."""
    kind: Kind
    institution: InstitutionOut
    share: dict
    person: Person
    card: IdCard | None = None
    coverage: dict[str, ProgStatus] | None = None
    shocks: list[Shock] | None = None
    referrals: list[Referral] | None = None
    area: Area | None = None
    households: int | None = None
    identity: Identity | None = None
    payments: list[Payment] | None = None
    score: int | None = None
    level: Level | None = None


class ScanRequestOut(BaseModel):
    """A scan only asks. No data until the citizen approves."""
    institution: InstitutionOut
    share: dict


class ApproveIn(BaseModel):
    approve: bool
    pin: str | None = None      # required to approve


class PendingRequest(BaseModel):
    id: str
    institution: InstitutionOut
    items: list[str]
    expires_at: str


class RequestsOut(BaseModel):
    requests: list[PendingRequest]


class ScanStatus(BaseModel):
    status: str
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


class GrantRow(BaseModel):
    id: str
    institution_id: str
    kind: Kind | None = None
    name_en: str
    name_kh: str
    created_at: str
    expires_at: str
    active: bool


class LogOut(BaseModel):
    entries: list[LogEntry]
    grants: list[GrantRow]
