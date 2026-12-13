# JUMNOUY · ជំនួយ - technical documentation

**Connecting ministry data so shock-affected families get help in time.**

JUMNOUY is a mediator between citizens, institutions and government data on the CamDX **sandbox** (synthetic data only).
A citizen signs in with an ID card and a PIN (with a simulated face check the first time) and shows a short-lived QR code. An institution scans it, the citizen
approves, and only then does it receive the slice of data set for its *type*, for ten minutes. Ministry data is read on demand and never written to disk.

Animated data-flow diagram: [`data_flow.html`](data_flow.html) (open in any browser, works offline).

---

## 1. Architecture

```
 Citizen browser ──┐                     ┌── CamDX sandbox API (HTTPS, bearer token, read-only)
                   ├── JUMNOUY server ────┤
 Institution ──────┘   FastAPI           └── SQLite: QR tokens, visits, audit, institutions
                       + RAM cache
```

| Layer | Technology | Role |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query | One PWA for both sides; Khmer and English |
| QR | `qrcode` (draw), `jsQR` (decode camera frames or an image, in the browser) | Card scan and visit scan |
| Backend | Python, FastAPI, uvicorn | Authentication, authorisation, data shaping, audit |
| Upstream client | `curl` subprocess with an in-memory TTL cache | The only component that holds the CamDX token |
| Own storage | SQLite | Access control and audit records only |
| Deploy | Multi-stage Docker image, one container | Serves the API and the built UI |

The browser never calls CamDX: the sandbox sends no CORS headers and the team token must stay on the server.

### Code map

| File | Responsibility |
|---|---|
| `backend/app/main.py` | HTTP routes, cookies, error mapping, static files |
| `backend/app/service.py` | Card matching, profile building, per-type view |
| `backend/app/extras.py` | Sections beyond the core: health, education, civil, business, vehicles, ... |
| `backend/app/access.py` | `Session`: field gate plus audit logging |
| `backend/app/institutions.py` | Institution types and the items each may receive (`KIND_ITEMS`) |
| `backend/app/camdx.py` | Upstream client and cache |
| `backend/app/db.py` | SQLite schema, QR tokens, visits, audit |
| `backend/app/security.py`, `card.py` | Signed cookies, passcode hashing, throttle, ID-card payload |
| `backend/app/rules.py` | Social-office priority score |

---

## 2. Identity and authentication

### 2.1 Citizen: ID card and PIN

The card's QR holds `JMNY-ID1.<base64url JSON>.<HMAC-SHA256, 32 hex>` with number, English and Khmer name, date of birth,
gender and issue date.

1. Verify the HMAC with the demo issuer key.
2. Find the `NATIONAL_ID` document with that number (MOI identity documents).
3. Load the person record and compare name (EN and KH, order-independent), date of birth, gender and issue date.
4. Refuse `LOST`, `REVOKED` or expired documents.

Then the PIN (6 digits):

- **First sign-in:** a face check, then the citizen chooses a PIN. **The face check is a mock-up**: it animates the steps
  (find the face, liveness head turn, compare with the record) and compares nothing. A camera or uploaded picture stays in
  the browser. The server only receives `face: "simulated"`.
- **Later sign-ins:** card and PIN. The same PIN is required to approve an institution's request.
- Stored as PBKDF2-HMAC-SHA256 with a per-person salt. Five wrong tries lock that person for ten minutes, on any device.
- A forgotten PIN has no self-service reset. For the demo: `python -m app.reset_pin` forgets all PINs.

Error codes: `card_invalid`, `card_mismatch`, `id_lost`, `id_revoked`, `id_expired`, `face_required`, `bad_pin`, `pin_locked`.

**Mock record photo.** The sandbox has no photos, so `backend/app/face.py` draws a face for each person (male or female by
the recorded gender, always the same for the same person). It is printed on the demo card and shown to an approved
institution, so staff can check the person in front of them against it.

### 2.2 Institution: code and passcode

Accounts are seed data (`backend/seed/institutions.json`), upserted at startup. Passcodes are stored as
PBKDF2-HMAC-SHA256 (120,000 iterations, 16-byte salt). Comparison is constant-time and an unknown code costs the same
hashing work as a known one. There is no public list of institutions.

### 2.3 Sessions and throttling

Cookie `jomnuy_session`: HMAC-SHA256-signed `{role, id, exp}`, 8 hours, `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS.
The signing key is `CHHAT_SECRET` or a random 32-byte `secret.key` (mode 0600) beside the database.
Failed card checks and sign-ins are limited to 6 per 10 minutes per client (in memory).

---

## 3. QR and visit lifecycle

| Stage | Rule |
|---|---|
| Issue | `GET /api/me/qr` creates a random token; content is `jomnuy:<token>`. The app asks for a new one every 25 s |
| Validity | 75 s |
| First scan | The token binds to that institution; any other gets `qr_used` |
| Request | A scan returns no data. The citizen has 60 s to approve or refuse; no answer counts as refused |
| Refused | `GET /api/scan/result/{visit}` answers 403 `not_approved`, "User didn't approve data viewing"; the citizen's QR tokens expire |
| Visit | 10 minutes from approval, per person and institution. A repeat scan re-uses the open visit without asking again |
| Screen | Polls `/api/scan/status/{visit}` every 4 s and wipes itself when the visit is over |
| Citizen ends | All open visits are closed and all outstanding QR tokens expire |

The QR contains no personal data. The institution never receives the person ID: the response uses the visit ID in its place.

---

## 4. Authorisation: what each institution type receives

The type decides which items are requested; the citizen approves or refuses the request as a whole. Nothing is read
from the ministries before approval.

| Type | Coverage | Other items |
|---|---|---|
| `clinic` | IDPoor, HEF, NSSF | NSSF payments |
| `hospital` | IDPoor, HEF, NSSF | NSSF payments, clinical records |
| `social` | IDPoor, HEF, NSSF, Family Package | shocks, referrals, identity documents, payments, household count, priority score |
| `planning` | IDPoor | shocks, referrals, household count |
| `nssf` | NSSF | payments |
| `identity` | – | identity documents |
| `school` | IDPoor | education records, shocks |
| `business` | – | businesses, tax registrations, patents, shocks |
| `transport` | – | vehicles and inspection status |
| `commune` | – | residences, civil records, birth notices, lost-document reports |
| `counter` | – | service applications and whether their evidence exists, identity documents |
| `flood` | Family Package | shocks, flood alerts and incidents in the area |

Every institution also receives the person's ID card details: names, mock photo, ID number, birth date, sex, issue and expiry dates. Where shock data is included, the area name comes with it.
Every data read goes through a `Session` object that holds the granted fields; a fetch for any other field raises `Denied`.

**Priority score** (social office only, when all four programmes are present): IDPoor 30, HEF 20, NSSF 15, Family
Package 10 (pending counts 60%), +15 for a lost or expired ID, +15 for a delivery gap, up to +10 for a shock within
180 days; the raw maximum of 115 is scaled to 100. High is 60 or more, medium 30 or more.
This formula is our own prototype, not a government rule.

---

## 5. JUMNOUY API

Interactive reference: `/api/docs`.

| Method and path | Who | Purpose |
|---|---|---|
| `GET /api/auth/session` | anyone | Who is signed in |
| `POST /api/auth/card` | anyone | Check a card without signing in; number returned masked |
| `POST /api/auth/citizen` | anyone | Sign in with a card and PIN (first time: face check, new PIN) |
| `POST /api/auth/institution` | anyone | Sign in with code and passcode |
| `POST /api/auth/logout` | anyone | Clear the cookie |
| `GET /api/me` | citizen | Coverage, payments, shocks, referrals, identity documents |
| `GET /api/me/more` | citizen | Applications, health, education, civil, residence, business, vehicles, flood |
| `GET /api/me/qr` | citizen | Fresh QR token |
| `POST /api/me/revoke` | citizen | End every visit and QR |
| `GET /api/me/log` | citizen | Who scanned, what was read, which visits are open |
| `GET /api/me/requests` | citizen | Who is waiting for approval, and for which items |
| `POST /api/me/requests/{visit}` | citizen | `{approve, pin}`; the PIN is required to approve |
| `POST /api/scan` | institution | Redeem a QR; creates a request, returns no data |
| `GET /api/scan/status/{visit}` | institution | `pending`, `approved`, `denied` or `ended` |
| `GET /api/scan/result/{visit}` | institution | The type's slice, only after approval |

There is no lookup by person ID and no search.

---

## 6. CamDX API usage

Base URL `https://sbh-api.tsc.gov.kh`, `GET` only, `Authorization: Bearer <team token>`.
"LINK" routes (`/moi/open-api/v1/people/{id}/...`) return records owned by other ministries.
The app uses **35 endpoints**. An endpoint offered by several ministries is listed once.
In the table, `M` means `/{owner}/open-api/v1`; `p` is a person and `h` one of their households.

| # | Upstream route | Data owner | Used for | Cache |
|---|---|---|---|---|
| 1 | `/moi/M/identity-documents?document_type=NATIONAL_ID` | MOI | Card sign-in | 1 h |
| 2 | `/moi/M/people/{p}` | MOI | Name, card match, identity status | 1 h |
| 3 | `/moi/M/people/{p}/identity-documents` | MOI | ID card shown on every approved scan; identity panel | 120 s |
| 4 | `/moi/M/people/{p}/households` | MOI | Household coverage and shocks | 120 s |
| 5 | `/moi/M/people/{p}/coverages` | MOP, MOH, MLVT, MOSVY | Programme status of the person | 120 s |
| 6 | `/moi/M/households/{h}/coverages` | MOP, MOH, MLVT, MOSVY | Programme status of the household | 120 s |
| 7 | `/moi/M/people/{p}/payment-statuses` | MLVT | NSSF payments | 120 s |
| 8 | `/moi/M/people/{p}/shock-events` | MOSVY | Shocks of the person | 120 s |
| 9 | `/moi/M/households/{h}/shock-events` | MOSVY | Shocks of the household | 120 s |
| 10 | `/moi/M/households/{h}/social-referrals` | MOSVY | Referrals | 120 s |
| 11 | `/moi/M/people/{p}/clinical-summaries` | MOH | Health record | 120 s |
| 12 | `/moi/M/people/{p}/appointments` | MOH | Appointments | 120 s |
| 13 | `/moi/M/people/{p}/referrals` | MOH | Medical referrals | 120 s |
| 14 | `/moi/M/people/{p}/education-records` | MOEYS | School record | 120 s |
| 15 | `/moi/M/people/{p}/residences` | MOI | Residence | 120 s |
| 16 | `/moi/M/people/{p}/civil-records` | MOI | Civil registry | 120 s |
| 17 | `/moi/M/people/{p}/birth-notices` | MOH | Birth notices | 120 s |
| 18 | `/moi/M/people/{p}/lost-reports` | MOI | Lost-document reports | 120 s |
| 19 | `/moi/M/people/{p}/organizations` | MOC | Owned businesses | 120 s |
| 20 | `/moc/M/organizations/{o}/tax-registrations` | MEF | Tax registration | 120 s |
| 21 | `/moc/M/organizations/{o}/patents` | MOC | Patents | 120 s |
| 22 | `/moi/M/people/{p}/vehicles` | MPWT | Vehicles and inspection | 120 s |
| 23 | `/moi/M/people/{p}/service-applications` | MOI and others | Applications | 120 s |
| 24 | `/{moi,mosvy,moc,moeys,mpwt}/M/service-definitions` | each | Application names and types | 1 h |
| 25 | `/moh/M/birth-notices/{id}` | MOH | Does an application's evidence exist? | 120 s |
| 26 | `/moi/M/residences/{id}` | MOI | Does an application's evidence exist? | 120 s |
| 27 | `/moi/M/lost-reports/{id}` | MOI | Does an application's evidence exist? | 120 s |
| 28 | `/mosvy/M/social-referrals/{id}` | MOSVY | Does an application's evidence exist? | 120 s |
| 29 | `/moc/M/organizations/{id}` | MOC | Does an application's evidence exist? | 120 s |
| 30 | `/moeys/M/education-records/{id}` | MOEYS | Does an application's evidence exist? | 120 s |
| 31 | `/mpwt/M/vehicles/{id}` | MPWT | Does an application's evidence exist? | 120 s |
| 32 | `/{mop,moh,mlvt,mosvy}/M/coverages/{id}` | MOP, MOH, MLVT, MOSVY | Does an application's evidence exist? | 120 s |
| 33 | `/mop/M/geo-areas/{a}` | MOP | Area name | 1 h |
| 34 | `/mop/M/geo-areas/{a}/public-alerts` | MPWT | Active flood alerts | 120 s |
| 35 | `/mop/M/geo-areas/{a}/incidents` | MPWT | Flood incidents | 120 s |

Used owners: MOI, MOH, MOP, MLVT, MOSVY, MOEYS, MOC, MEF, MPWT. Not used by the app: MOT, MISTI, VERIFY. Field details for every route are in [section 10](#10-field-reference).

### Call volume (empty cache, one household)

| Action | Upstream calls |
|---|---|
| Card sign-in | 2 |
| Citizen core record (`/api/me`) | about 9 |
| Citizen extra sections (`/api/me/more`) | about 18, plus 2 per business and up to a few per application |
| Clinic scan | 0 until approved, then about 5 |
| QR refresh, status poll, institution sign-in, log, revoke | 0 (the session check may read the person record once an hour) |

Calls inside a request run in parallel where independent. Repeats within the cache lifetime cost nothing, and a log line is
printed every 25 upstream calls. An upstream failure becomes HTTP 502 `upstream`.

---

## 7. How data is used and stored

### 7.1 Where each kind of data lives

| Data | Location | Lifetime |
|---|---|---|
| Ministry records | Server RAM cache | Fresh for 120 s or 1 h; stale entries stay in memory until overwritten or restart |
| CamDX token | `.env` or environment, server only | Passed to `curl` on stdin, not in process arguments or logs; not baked into the image |
| QR tokens | SQLite `qr_tokens` | 75 s; expired rows are deleted at the next issue |
| Visits | SQLite `grants` | Kept (history for the citizen) |
| Audit entries | SQLite `audit` | Kept |
| Institution accounts | SQLite `institutions` | Re-seeded at start; hashed passcodes |
| Session | Browser cookie | 8 h |
| Language, theme, colour | Browser `localStorage` | Until cleared |
| Data on screen | Browser memory | Cleared on sign-out; scan results also when the visit ends |
| Offline app shell | Service worker cache | Static files only; `/api/` is never cached |

No ministry record is written to the database or to the browser's persistent storage.

### 7.2 Database schema

```sql
qr_tokens    (token PK, person_id, expires_at, bound_to)
grants       (id PK, person_id, grantee, created_at, expires_at, ended_at, approved_at, denied_at)
audit        (id PK, ts, request_id, person_id, actor, purpose, consent_id, owner, route, decision)
pins         (person_id PK, salt, pin_hash, created_at)
institutions (id PK, kind, ministry, name_en, name_kh, area_en, area_kh, salt, pass_hash)
```

`audit.consent_id` holds the visit ID. One row is written per data read by an institution; the citizen's log groups them
by scan. A citizen reading their own record is not logged.

### 7.3 Data path of one scan

1. The institution's browser decodes the QR and posts the token.
2. The server resolves it, binds it to that institution and creates a pending request.
3. The citizen's app (polling every 2 s) shows who is asking and for what. The citizen approves or refuses.
4. The institution's screen (polling every 1.5 s) sees the approval and asks for the result.
5. A `Session` is created with the type's fields only.
6. Records are fetched (cache first), and each read is audited.
7. The server keeps only what the type may see and returns it as JSON.
8. The browser holds it in memory until the visit ends.

---

## 8. Security posture and known limits

In place: citizen PIN at sign-in and approval, citizen approval before any read, signed `HttpOnly` cookies, hashed passcodes, sign-in throttling, server-side per-type filtering, short-lived
single-institution QR tokens, citizen-side revocation and log, a read-only container with all capabilities dropped,
published on `127.0.0.1` by default.

Limits of this prototype:

- **ID cards are demo cards.** The issuer key has a default in the source, so anyone with the code can forge a card.
- **The face check is not real.** Whoever first signs in with a card sets its PIN, so a stolen card of someone who never
  registered can be claimed. Staff comparing the record photo is the only check of the person. Production needs
  CamDigiKey face matching with liveness, verified on the server, and MOI signature verification of the card.
- **Institution accounts are seeded demo passcodes.** Change them before exposing the app; production should use
  CamDX-issued credentials.
- **Filtering happens after fetching** for coverage: the server reads all of a person's programmes, then drops those the
  type may not see. Record identifiers are in the JSON even though the screens do not show them.
- **The audit log is incomplete and coarse.** Evidence-existence checks, area names and service definitions are not
  logged. Reads through LINK routes also list MOI as an owner even when the record belongs to another ministry.
- The throttle and cache are per process; the client address is taken from `X-Forwarded-For`, which is only trustworthy
  behind a proxy that sets it.
- List reads take the first 100 rows, which is enough for this dataset.
- Khmer text is a draft awaiting native review; sandbox-provided names and titles are English only.

---

## 9. Running it

```bash
echo 'CAMDX_TOKEN=<team token>' > .env
./run.sh deploy start            # http://127.0.0.1:18732
./run.sh dev start               # hot reload on http://127.0.0.1:8080
.venv/bin/python scripts/smoke_test.py http://127.0.0.1:8081   # API checks, fresh database
cd frontend && npm run e2e       # browser checks
```

Camera scanning and installing as an app need HTTPS (a tunnel or reverse proxy). Demo cards: `demo/id-cards/`;
demo accounts: `demo/institutions.md`.

---

## 10. Field reference

### 10.1 CamDX records

Taken from the sandbox's published `openapi.json`. `M` means `/{owner}/open-api/v1`; `p`, `h`, `o`, `a` are a person, household, organisation and area.
A route without a final `{id}` that returns a list wraps it as `{items, total, limit, offset}`; the app asks for `limit=100`.
`/people/{p}`, `/geo-areas/{a}` and `.../{id}` routes return one record.

**Read** marks the fields the backend uses. The others arrive from CamDX and are dropped. A by-ID route that only checks an application's evidence reads no field at all.

#### Person

Endpoints: `/moi/M/people/{p}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  |  |
| `full_name` | string | yes |  | ✓ |
| `dob` | string | yes |  | ✓ |
| `gender` | string |  | `F`, `M`, `UNSPECIFIED` | ✓ |
| `identity_status` | string | yes | `VERIFIED`, `UNVERIFIED`, `REVOKED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `civil_registration_status` | string | yes | `NOT_REGISTERED`, `REGISTERED`, `UNKNOWN` |  |
| `assigned_identity_ref` | string |  |  |  |
| `last_name_kh` | string |  |  |  |
| `first_name_kh` | string |  |  |  |
| `last_name_en` | string |  |  |  |
| `first_name_en` | string |  |  |  |
| `full_name_kh` | string |  |  | ✓ |

#### IdentityDocument

Endpoints: `/moi/M/identity-documents?document_type=NATIONAL_ID`, `/moi/M/people/{p}/identity-documents`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person | ✓ |
| `document_type` | string | yes | `NATIONAL_ID`, `PASSPORT`, `FAMILY_BOOK`, `RESIDENCE_BOOK` | ✓ |
| `document_ref` | string | yes |  | ✓ |
| `issued_date` | string | yes |  | ✓ |
| `expired_date` | string |  |  | ✓ |
| `status` | string | yes | `VALID`, `LOST`, `REVOKED`, `EXPIRED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `household_id` | string |  | → Household |  |

#### Household

Endpoints: `/moi/M/people/{p}/households`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `household_id` | string | yes |  | ✓ |
| `member_ids` | array | yes |  |  |
| `area_id` | string | yes | → GeoArea |  |
| `status` | string | yes | `ACTIVE`, `CLOSED` |  |
| `source_owner_id` | string | yes | → Organization |  |
| `relationships` | array |  |  |  |

#### Coverage

Endpoints: `/moi/M/people/{p}/coverages`, `/moi/M/households/{h}/coverages`, `/{mop,moh,mlvt,mosvy}/M/coverages/{id}`

The by-ID route is only an existence check: no field is read from it.

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `programme_code` | string | yes | `IDPOOR`, `NSSF`, `HEF`, `FAMILY_PACKAGE` | ✓ |
| `person_id` | string |  | → Person | ✓ |
| `household_id` | string |  | → Household | ✓ |
| `status` | string | yes | `ELIGIBLE`, `NOT_ELIGIBLE`, `UNKNOWN`, `PENDING`, `EXPIRED` | ✓ |
| `assessed_on` | string | yes |  | ✓ |
| `valid_until` | string |  |  | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `program_record_ref` | string | yes |  | ✓ |
| `basis` | string | yes | `HOUSEHOLD_ASSESSMENT`, `MEMBER_COVERAGE`, `HEALTH_EQUITY_ASSESSMENT`, `FAMILY_BENEFIT_ASSESSMENT` | ✓ |

#### PaymentStatus

Endpoints: `/moi/M/people/{p}/payment-statuses`

The record does not say whether it is money paid into NSSF or paid out by it, has no date or period, and does not point to a coverage record.

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `program` | string | yes | `NSSF` | ✓ |
| `amount` | string | yes |  | ✓ |
| `currency` | string | yes | `KHR`, `USD` | ✓ |
| `status` | string | yes | `PENDING`, `PAID`, `FAILED` | ✓ |
| `payment_ref` | string | yes |  | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### ShockEvent

Endpoints: `/moi/M/people/{p}/shock-events`, `/moi/M/households/{h}/shock-events`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `household_id` | string |  | → Household |  |
| `area_id` | string | yes | → GeoArea | ✓ |
| `event_type` | string | yes | `RETURNEE`, `FLOOD`, `JOB_LOSS`, `OTHER` | ✓ |
| `occurred_on` | string | yes |  | ✓ |
| `source_ref` | string | yes |  | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### SocialReferral

Endpoints: `/moi/M/households/{h}/social-referrals`, `/mosvy/M/social-referrals/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `shock_event_id` | string |  | → ShockEvent | ✓ |
| `household_id` | string | yes | → Household |  |
| `area_id` | string | yes | → GeoArea |  |
| `priority` | string | yes | `LOW`, `MEDIUM`, `HIGH` | ✓ |
| `status` | string | yes | `PENDING_REVIEW`, `APPROVED`, `REFERRED`, `CLOSED`, `REJECTED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### ClinicalSummary

Endpoints: `/moi/M/people/{p}/clinical-summaries`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `facility_id` | string | yes | → Facility | ✓ |
| `record_date` | string | yes |  | ✓ |
| `blood_group` | string |  | `A_POS`, `A_NEG`, `B_POS`, `B_NEG`, `AB_POS`, `AB_NEG`, `O_POS`, `O_NEG`, `UNKNOWN` | ✓ |
| `allergies` | string |  |  | ✓ |
| `vaccination_summary` | string |  |  | ✓ |
| `follow_up_on` | string |  |  | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Appointment

Endpoints: `/moi/M/people/{p}/appointments`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `facility_id` | string | yes | → Facility | ✓ |
| `person_id` | string |  | → Person |  |
| `practitioner_id` | string |  | → Practitioner |  |
| `appointment_time` | string | yes |  | ✓ |
| `queue_minutes` | integer |  |  |  |
| `status` | string | yes | `AVAILABLE`, `BOOKED`, `COMPLETED`, `CANCELLED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Referral

Endpoints: `/moi/M/people/{p}/referrals`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `from_facility_id` | string | yes | → Facility |  |
| `to_facility_id` | string |  | → Facility |  |
| `clinical_summary_id` | string | yes | → ClinicalSummary | ✓ |
| `status` | string | yes | `ISSUED`, `ACCEPTED`, `COMPLETED`, `CANCELLED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### EducationRecord

Endpoints: `/moi/M/people/{p}/education-records`, `/moeys/M/education-records/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `record_type` | string | yes | `BACII`, `ENROLLMENT` | ✓ |
| `institution_id` | string | yes | → Organization |  |
| `exam_ref` | string |  |  | ✓ |
| `academic_year` | string | yes |  | ✓ |
| `result` | string | yes | `PASS`, `FAIL`, `ENROLLED`, `NOT_ENROLLED`, `UNKNOWN` | ✓ |
| `grade` | string |  |  | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `record_authority_id` | string | yes | → Organization |  |

#### Residence

Endpoints: `/moi/M/people/{p}/residences`, `/moi/M/residences/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `household_id` | string |  | → Household | ✓ |
| `area_id` | string | yes | → GeoArea | ✓ |
| `valid_from` | string | yes |  | ✓ |
| `valid_to` | string |  |  | ✓ |
| `status` | string | yes | `ACTIVE`, `CLOSED`, `PENDING` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### CivilRecord

Endpoints: `/moi/M/people/{p}/civil-records`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `record_type` | string | yes | `BIRTH`, `MARRIAGE` | ✓ |
| `person_id` | string | yes | → Person |  |
| `related_person_id` | string |  | → Person |  |
| `birth_notice_id` | string |  | → BirthNotice |  |
| `registration_area_id` | string | yes | → GeoArea |  |
| `registered_on` | string |  |  | ✓ |
| `certificate_ref` | string |  |  | ✓ |
| `status` | string | yes | `PENDING`, `REGISTERED`, `CORRECTED`, `REVOKED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### BirthNotice

Endpoints: `/moi/M/people/{p}/birth-notices`, `/moh/M/birth-notices/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `child_id` | string | yes | → Person |  |
| `parent_id` | string | yes | → Person |  |
| `facility_id` | string | yes | → Facility |  |
| `birth_date` | string | yes |  | ✓ |
| `notice_date` | string | yes |  |  |
| `area_id` | string | yes | → GeoArea |  |
| `status` | string | yes | `REPORTED`, `ACKNOWLEDGED`, `CORRECTED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `guardian_id` | string |  | → Person |  |

#### LostReport

Endpoints: `/moi/M/people/{p}/lost-reports`, `/moi/M/lost-reports/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `person_id` | string | yes | → Person |  |
| `document_id` | string | yes | → IdentityDocument | ✓ |
| `area_id` | string | yes | → GeoArea |  |
| `reported_at` | string | yes |  | ✓ |
| `status` | string | yes | `REPORTED`, `VERIFIED`, `REJECTED`, `FORWARDED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Organization

Endpoints: `/moi/M/people/{p}/organizations`, `/moc/M/organizations/{id}`

From `main_business_activity` the app reads `description_en` and `description_kh`.

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `legal_name` | string | yes |  | ✓ |
| `kind` | string | yes | `BUSINESS`, `GOVERNMENT`, `EDUCATION`, `HEALTH_PROVIDER`, `OTHER` |  |
| `company_registration_number` | string |  |  | ✓ |
| `area_id` | string | yes | → GeoArea |  |
| `status` | string | yes | `ACTIVE`, `INACTIVE`, `UNKNOWN` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `company_type_code` | string |  | `PRIVATE_LIMITED`, `PUBLIC_LIMITED`, `FOREIGN_BRANCH`, `REPRESENTATIVE_OFFICE`, `SOLE_PROPRIETORSHIP`, `GENERAL_PARTNERSHIP`, `LIMITED_PARTNERSHIP` |  |
| `company_registration_date` | string |  |  |  |
| `company_telephone_number` | string |  |  |  |
| `company_email` | string |  |  |  |
| `company_address` | object |  |  |  |
| `owner_id` | string |  | → Person |  |
| `business_objectives` | array |  |  |  |
| `main_business_activity` | object |  |  | ✓ |

#### TaxRegistration

Endpoints: `/moc/M/organizations/{o}/tax-registrations`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `organization_id` | string | yes | → Organization |  |
| `tin` | string | yes |  | ✓ |
| `status` | string | yes | `ACTIVE`, `INACTIVE`, `UNKNOWN` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Patent

Endpoints: `/moc/M/organizations/{o}/patents`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `company_single_id` | string | yes | → Organization |  |
| `tax_registration_id` | string | yes | → TaxRegistration |  |
| `tin` | string | yes |  | ✓ |
| `patent_year` | integer | yes |  | ✓ |
| `issued_date` | string | yes |  |  |
| `valid_until` | string | yes |  | ✓ |
| `main_business_activity` | string | yes | `3290`, `4690`, `4719`, `5510` |  |
| `status` | string | yes | `ACTIVE`, `EXPIRED`, `REVOKED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Vehicle

Endpoints: `/moi/M/people/{p}/vehicles`, `/mpwt/M/vehicles/{id}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `registration_ref` | string | yes |  | ✓ |
| `owner_id` | string | yes | → Person |  |
| `vehicle_type` | string | yes | `CAR`, `MOTORCYCLE`, `OTHER` | ✓ |
| `status` | string | yes | `REGISTERED`, `SUSPENDED`, `TRANSFER_PENDING` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |
| `plate_number` | string |  |  | ✓ |
| `vin_number` | string |  |  | ✓ |
| `body_type` | string |  | `SEDAN`, `SUV`, `PICK_UP`, `TRUCK` |  |
| `color` | string |  |  |  |
| `brand` | string |  |  | ✓ |
| `model` | string |  |  | ✓ |
| `manufactured_date` | string |  |  |  |
| `energy_type` | string |  | `GASOLINE`, `DIESEL`, `HYBRID`, `EV` |  |
| `load_capacity_kg` | integer |  |  |  |
| `total_passenger` | integer |  |  |  |
| `inspection_issued_date` | string |  |  |  |
| `inspection_expired_date` | string |  |  | ✓ |
| `inspection_status` | string |  | `GOOD`, `MODERATE`, `BAD` | ✓ |

#### ServiceApplication

Endpoints: `/moi/M/people/{p}/service-applications`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `service_id` | string | yes | → ServiceDefinition | ✓ |
| `applicant_id` | string | yes | → Person |  |
| `related_person_id` | string |  | → Person |  |
| `related_record_id` | string |  |  | ✓ |
| `related_record_type` | string |  |  | ✓ |
| `submitted_at` | string | yes |  | ✓ |
| `status` | string | yes | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `COMPLETED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### ServiceDefinition

Endpoints: `/{moi,mosvy,moc,moeys,mpwt}/M/service-definitions`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `service_name` | string | yes |  | ✓ |
| `provider_id` | string | yes | → Organization |  |
| `service_type` | string | yes | `BIRTH`, `RESIDENCE`, `SCHOLARSHIP`, `VEHICLE_TRANSFER`, `ID_REPLACEMENT`, `BUSINESS`, `OTHER` | ✓ |
| `required_evidence` | array | yes |  |  |
| `source_owner_id` | string | yes | → Organization |  |

#### GeoArea

Endpoints: `/mop/M/geo-areas/{a}`

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  |  |
| `code` | string | yes |  |  |
| `level` | string | yes | `PROVINCE`, `DISTRICT`, `COMMUNE`, `VILLAGE` |  |
| `name_kh` | string | yes |  | ✓ |
| `name_en` | string |  |  | ✓ |
| `parent_code` | string |  |  |  |
| `code_list_version` | string | yes | `GEO-0.2` |  |
| `source_owner_id` | string | yes | → Organization |  |

#### PublicAlert

Endpoints: `/mop/M/geo-areas/{a}/public-alerts`

The app keeps only `FLOOD` alerts that are `ACTIVE`.

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `alert_type` | string | yes | `WEATHER`, `FLOOD`, `ROAD_WORK`, `EVENT`, `FIRE` | ✓ |
| `area_id` | string | yes | → GeoArea |  |
| `road_id` | string |  | → RoadSegment |  |
| `title` | string | yes |  | ✓ |
| `starts_at` | string | yes |  | ✓ |
| `ends_at` | string |  |  |  |
| `status` | string | yes | `ACTIVE`, `CANCELLED`, `EXPIRED` | ✓ |
| `severity` | string | yes | `INFO`, `WATCH`, `WARNING` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

#### Incident

Endpoints: `/mop/M/geo-areas/{a}/incidents`

The app keeps only `FLOOD` incidents that are not `RESOLVED`.

| Field | Type | Required | Values / refers to | Read |
|---|---|---|---|---|
| `id` | string | yes |  | ✓ |
| `incident_type` | string | yes | `POTHOLE`, `CLOSURE`, `FLOOD`, `FIRE` | ✓ |
| `road_id` | string |  | → RoadSegment |  |
| `area_id` | string | yes | → GeoArea |  |
| `latitude` | number | yes |  |  |
| `longitude` | number | yes |  |  |
| `reported_at` | string | yes |  |  |
| `severity` | string | yes | `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN` | ✓ |
| `report_count` | integer | yes |  |  |
| `status` | string | yes | `REPORTED`, `VERIFIED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED` | ✓ |
| `source_owner_id` | string | yes | → Organization |  |

### 10.2 JUMNOUY API

Generated from the server's own schema (also browsable at `/api/docs`). Empty optional fields are left out of most responses.

| Endpoint | Request body | Response |
|---|---|---|
| `GET /api/auth/session` |  | `SessionOut` |
| `POST /api/auth/card` | `CardIn` | `CardOut` |
| `POST /api/auth/citizen` | `CitizenIn` | `SessionOut` |
| `POST /api/auth/institution` | `InstitutionLoginIn` | `SessionOut` |
| `POST /api/auth/logout` |  | `OkOut` |
| `GET /api/me` |  | `Profile` |
| `GET /api/me/more` |  | `MoreOut` |
| `GET /api/me/qr` |  | `QrOut` |
| `POST /api/me/revoke` |  | `OkOut` |
| `GET /api/me/log` |  | `LogOut` |
| `GET /api/me/requests` |  | `RequestsOut` |
| `POST /api/me/requests/{visit}` | `ApproveIn` | `OkOut` |
| `POST /api/scan` | `ScanIn` | `ScanRequestOut` |
| `GET /api/scan/status/{visit}` |  | `ScanStatus` |
| `GET /api/scan/result/{visit}` |  | `ScanOut` |

#### SessionOut

| Field | Type | Always present |
|---|---|---|
| `role` | `citizen`, `institution` |  |
| `person` | `Person` |  |
| `institution` | `InstitutionOut` |  |

#### CardIn

| Field | Type | Always present |
|---|---|---|
| `card` | string | yes |

#### CardOut

| Field | Type | Always present |
|---|---|---|
| `name` | string | yes |
| `name_kh` | string | yes |
| `number` | string | yes |
| `verified` | list of string | yes |
| `has_pin` | boolean | yes |
| `photo` | string | yes |

#### CitizenIn

| Field | Type | Always present |
|---|---|---|
| `card` | string | yes |
| `pin` | string | yes |
| `face` | string |  |

#### InstitutionLoginIn

| Field | Type | Always present |
|---|---|---|
| `institution_id` | string | yes |
| `passcode` | string | yes |

#### OkOut

| Field | Type | Always present |
|---|---|---|
| `ok` | boolean |  |

#### Profile

| Field | Type | Always present |
|---|---|---|
| `person` | `Person` | yes |
| `granted` | list of string | yes |
| `households` | integer |  |
| `card` | `IdCard` |  |
| `coverage` | map of `ProgStatus` |  |
| `shocks` | list of `Shock` |  |
| `referrals` | list of `Referral` |  |
| `area` | `Area` |  |
| `identity` | `Identity` |  |
| `payments` | list of `Payment` |  |

#### MoreOut

| Field | Type | Always present |
|---|---|---|
| `education` | list of object |  |
| `clinical` | object |  |
| `business` | list of object |  |
| `vehicles` | list of object |  |
| `residences` | list of object |  |
| `civil` | object |  |
| `lostid` | list of object |  |
| `applications` | list of object |  |
| `flood` | object |  |

#### QrOut

| Field | Type | Always present |
|---|---|---|
| `code` | string | yes |
| `ttl` | integer | yes |

#### LogOut

| Field | Type | Always present |
|---|---|---|
| `entries` | list of `LogEntry` | yes |
| `grants` | list of `GrantRow` | yes |

#### RequestsOut

| Field | Type | Always present |
|---|---|---|
| `requests` | list of `PendingRequest` | yes |

#### ApproveIn

| Field | Type | Always present |
|---|---|---|
| `approve` | boolean | yes |
| `pin` | string |  |

#### ScanIn

| Field | Type | Always present |
|---|---|---|
| `code` | string | yes |

#### ScanRequestOut

| Field | Type | Always present |
|---|---|---|
| `institution` | `InstitutionOut` | yes |
| `share` | object | yes |

#### ScanStatus

| Field | Type | Always present |
|---|---|---|
| `status` | string | yes |
| `active` | boolean | yes |
| `expires_at` | string | yes |

#### ScanOut

| Field | Type | Always present |
|---|---|---|
| `education` | list of object |  |
| `clinical` | object |  |
| `business` | list of object |  |
| `vehicles` | list of object |  |
| `residences` | list of object |  |
| `civil` | object |  |
| `lostid` | list of object |  |
| `applications` | list of object |  |
| `flood` | object |  |
| `kind` | `clinic`, `social`, `planning`, `nssf`, `identity`, `hospital`, `school`, `business`, `transport`, `commune`, `counter`, `flood` | yes |
| `institution` | `InstitutionOut` | yes |
| `share` | object | yes |
| `person` | `Person` | yes |
| `card` | `IdCard` |  |
| `coverage` | map of `ProgStatus` |  |
| `shocks` | list of `Shock` |  |
| `referrals` | list of `Referral` |  |
| `area` | `Area` |  |
| `households` | integer |  |
| `identity` | `Identity` |  |
| `payments` | list of `Payment` |  |
| `score` | integer |  |
| `level` | `high`, `mid`, `low` |  |

#### Person

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `name` | string |  |
| `name_kh` | string |  |

#### InstitutionOut

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `kind` | `clinic`, `social`, `planning`, `nssf`, `identity`, `hospital`, `school`, `business`, `transport`, `commune`, `counter`, `flood` | yes |
| `name_en` | string | yes |
| `name_kh` | string | yes |
| `ministry` | string | yes |
| `area_en` | string |  |
| `area_kh` | string |  |

#### IdCard

| Field | Type | Always present |
|---|---|---|
| `photo` | string | yes |
| `number` | string |  |
| `dob` | string |  |
| `gender` | string |  |
| `issued` | string |  |
| `expires` | string |  |

#### ProgStatus

| Field | Type | Always present |
|---|---|---|
| `status` | string | yes |
| `owner` | string | yes |
| `valid_until` | string |  |
| `record` | string |  |
| `scope` | string |  |
| `program_record_ref` | string |  |
| `assessed_on` | string |  |
| `basis` | string |  |

#### Shock

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `type` | string | yes |
| `date` | string | yes |
| `area_id` | string | yes |
| `source_ref` | string |  |

#### Referral

| Field | Type | Always present |
|---|---|---|
| `status` | string | yes |
| `priority` | string | yes |
| `id` | string |  |
| `shock_event_id` | string |  |

#### Area

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `kh` | string |  |
| `en` | string |  |

#### Identity

| Field | Type | Always present |
|---|---|---|
| `person_status` | string |  |
| `docs` | list of `Doc` | yes |

#### Payment

| Field | Type | Always present |
|---|---|---|
| `program` | string | yes |
| `status` | string | yes |
| `id` | string |  |
| `amount` | string |  |
| `currency` | string |  |
| `payment_ref` | string |  |

#### LogEntry

| Field | Type | Always present |
|---|---|---|
| `ts` | string | yes |
| `institution_id` | string | yes |
| `kind` | `clinic`, `social`, `planning`, `nssf`, `identity`, `hospital`, `school`, `business`, `transport`, `commune`, `counter`, `flood` |  |
| `name_en` | string | yes |
| `name_kh` | string | yes |
| `purpose` | string | yes |
| `owners` | list of string | yes |
| `decision` | string | yes |
| `calls` | integer | yes |

#### GrantRow

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `institution_id` | string | yes |
| `kind` | `clinic`, `social`, `planning`, `nssf`, `identity`, `hospital`, `school`, `business`, `transport`, `commune`, `counter`, `flood` |  |
| `name_en` | string | yes |
| `name_kh` | string | yes |
| `created_at` | string | yes |
| `expires_at` | string | yes |
| `active` | boolean | yes |

#### PendingRequest

| Field | Type | Always present |
|---|---|---|
| `id` | string | yes |
| `institution` | `InstitutionOut` | yes |
| `items` | list of string | yes |
| `expires_at` | string | yes |

#### Doc

| Field | Type | Always present |
|---|---|---|
| `type` | string | yes |
| `status` | string | yes |
| `id` | string |  |
| `document_ref` | string |  |
| `issued_date` | string |  |
| `expired_date` | string |  |

#### Inside the extra sections

The schema types these loosely; their contents, from `backend/app/extras.py`:

| Section | Fields of each entry |
|---|---|
| `education` | `id, exam_ref, type, year, result, grade` |
| `clinical.summaries` | `id, facility_id, date, vaccination, allergies, blood_group, follow_up_on` |
| `clinical.appointments` | `id, facility_id, time, status` |
| `clinical.referrals` | `id, clinical_summary_id, status` |
| `vehicles` | `id, registration_ref, vin, type, status, plate, brand, model, inspection, inspection_expires` |
| `residences` | `id, household_id, status, since, until, area {id, kh, en}` |
| `civil.records` | `id, certificate_ref, type, status, registered_on` |
| `civil.births` | `id, birth_date, status` |
| `lostid` | `id, document_id, status, reported_at` |
| `business` | `id, registration, name, status, activity_en, activity_kh, tax [{id, tin, status}], patents [{id, tin, year, status, valid_until}]` |
| `applications` | `id, service_id, related_record_id, service, type, status, submitted_at, evidence {type, found}` |
| `flood` | `area, hit, alerts [{id, title, severity, starts_at}], incidents [{id, status, severity}]` |
| `share` (scan) | `id, status, expires_at` |
