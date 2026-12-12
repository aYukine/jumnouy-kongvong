"""Request/response models (the API contract; also what /api/docs shows)."""
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

PERSON_PATTERN = r"^PERSON-[0-9]{4}$"
PersonId = Annotated[str, StringConstraints(pattern=PERSON_PATTERN)]
FieldName = Literal["coverage", "shock", "identity", "payment"]
Mode = Literal["self", "clinic", "assisted"]


class ConsentIn(BaseModel):
    person_id: PersonId
    mode: Mode = "self"
    fields: list[FieldName] = Field(min_length=1)


class RevokeIn(BaseModel):
    person_id: PersonId


class Created(BaseModel):
    id: str


class Enrolled(BaseModel):
    enrolled: int


class OkOut(BaseModel):
    ok: bool = True


class DirectoryPerson(BaseModel):
    id: str
    name: str | None = None
    name_kh: str | None = None
    event: str


class Person(BaseModel):
    id: str
    name: str | None = None
    name_kh: str | None = None


class ConsentRef(BaseModel):
    id: str | None = None
    expires_at: str | None = None
    mode: str | None = None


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
    level: Literal["high", "mid", "low"]
    shock: str | None = None


class Profile(BaseModel):
    person: Person
    granted: list[str]
    consent: ConsentRef
    households: list[str]
    coverage: dict[str, ProgStatus] | None = None
    shocks: list[Shock] | None = None
    referrals: list[Referral] | None = None
    area: Area | None = None
    identity: Identity | None = None
    payments: list[Payment] | None = None
    hints: list[Hint]
    score: int
    level: Literal["high", "mid", "low"]


class ClinicView(BaseModel):
    """What a clinic may see: official coverage only."""
    person: Person
    granted: list[str]
    consent: ConsentRef
    coverage: dict[str, ProgStatus]
    hints: list[Hint]


class AuditEntry(BaseModel):
    ts: str
    actor: str
    purpose: str
    consent_id: str | None = None
    owners: list[str]
    decision: str
    calls: int


class ConsentRow(BaseModel):
    id: str
    person_id: str
    mode: str
    purpose: str
    fields: list[str]
    created_at: str
    expires_at: str
    revoked_at: str | None = None
    active: bool


class AuditOut(BaseModel):
    entries: list[AuditEntry]
    consents: list[ConsentRow]
