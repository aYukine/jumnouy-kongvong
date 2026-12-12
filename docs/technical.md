# JUMNOUY · ជំនួយ — technical documentation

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
In the table, `M` means `/{owner}/open-api/v1`; `p` is a person and `h` one of their households.

| Upstream route | Data owner | Used for | Cache |
|---|---|---|---|
| `/moi/M/identity-documents?document_type=NATIONAL_ID` | MOI | Card sign-in | 1 h |
| `/moi/M/people/{p}` | MOI | Name, card match, identity status | 1 h |
| `/moi/M/people/{p}/identity-documents` | MOI | ID card shown on every approved scan; identity panel | 120 s |
| `/moi/M/people/{p}/households` | MOI | Household coverage and shocks | 120 s |
| `/moi/M/people/{p}/coverages`, `/households/{h}/coverages` | MOP, MOH, MLVT, MOSVY | Programme status | 120 s |
| `/moi/M/people/{p}/payment-statuses` | MLVT | NSSF payments | 120 s |
| `/moi/M/people/{p}/shock-events`, `/households/{h}/shock-events` | MOSVY | Shocks | 120 s |
| `/moi/M/households/{h}/social-referrals` | MOSVY | Referrals | 120 s |
| `/moi/M/people/{p}/clinical-summaries`, `/appointments`, `/referrals` | MOH | Health record | 120 s |
| `/moi/M/people/{p}/education-records` | MOEYS | School record | 120 s |
| `/moi/M/people/{p}/residences` | MOI | Residence | 120 s |
| `/moi/M/people/{p}/civil-records` | MOI | Civil registry | 120 s |
| `/moi/M/people/{p}/birth-notices` | MOH | Birth notices | 120 s |
| `/moi/M/people/{p}/lost-reports` | MOI | Lost-document reports | 120 s |
| `/moi/M/people/{p}/organizations` | MOC | Owned businesses | 120 s |
| `/moc/M/organizations/{o}/tax-registrations` | MEF | Tax registration | 120 s |
| `/moc/M/organizations/{o}/patents` | MOC | Patents | 120 s |
| `/moi/M/people/{p}/vehicles` | MPWT | Vehicles and inspection | 120 s |
| `/moi/M/people/{p}/service-applications` | MOI and others | Applications | 120 s |
| `/{moi,mosvy,moc,moeys,mpwt}/M/service-definitions` | each | Application names and types | 1 h |
| `/{owner}/M/{resource}/{id}` (birth notice, residence, lost report, referral, organisation, education record, vehicle, coverage) | several | Does an application's evidence exist? | 120 s |
| `/mop/M/geo-areas/{a}` | MOP | Area name | 1 h |
| `/mop/M/geo-areas/{a}/public-alerts`, `/incidents` | MPWT | Active flood alerts and incidents | 120 s |

Used owners: MOI, MOH, MOP, MLVT, MOSVY, MOEYS, MOC, MEF, MPWT. Not used by the app: MOT, MISTI, VERIFY.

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
