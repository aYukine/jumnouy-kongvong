# CamDX Hackathon 2026 — Sandbox API: All-in-One Documentation

> Compiled from the developer wiki at <https://sbh-wiki.tsc.gov.kh/> (Getting Started, API Explorer, Semantic Catalogue, Synthetic Datasets, Practical Examples, Technical Support), the wiki-token route list, and the API's OpenAPI contract. Retrieved 2026-12-12.
>
> **Disclaimer (from the wiki):** All data is synthetic and fictional, generated for the CamDX Hackathon 2026. It is not real system data. Some records use real place names, but every record is made up. The sandbox does not show what CamDX or any government system can do, and the wiki makes no calls to CamDX, CamDigiKey or any government system.

---

## Table of contents

1. [Overview](#1-overview)
2. [Getting started](#2-getting-started)
3. [API conventions](#3-api-conventions)
4. [Querying: pagination & filters](#4-querying-pagination--filters)
5. [Errors & troubleshooting](#5-errors--troubleshooting)
6. [Route reference (all 182 routes)](#6-route-reference)
7. [Filter reference (per entity)](#7-filter-reference-per-entity)
8. [Semantic catalogue (data model)](#8-semantic-catalogue-data-model)
9. [Synthetic datasets (offline download)](#9-synthetic-datasets-offline-download)
10. [Practical example: eKYC with CamDigiKey](#10-practical-example-ekyc-with-camdigikey)
11. [Technical support](#11-technical-support)
12. [Quick-start code snippets](#12-quick-start-code-snippets)
13. [Links](#13-links)

---

## 1. Overview

| Item | Value |
|---|---|
| Name | CamDX Hackathon Sandbox API |
| Type | Read-only REST API (GET/HEAD only) |
| Base URL | `https://sbh-api.tsc.gov.kh` |
| Swagger UI | <https://sbh-api.tsc.gov.kh/docs> |
| OpenAPI contract | <https://sbh-api.tsc.gov.kh/openapi.json> (OpenAPI 3.1) |
| Dataset version | v1.0 — codename "នំផ្លែអាយ" (Num Plae Ai) |
| Schema version | 0.2 |
| Data snapshot (`asOf`) | `2026-12-02T09:00:00+07:00` |
| Served records | 1,972 across 37 entities, 11 owners (10 ministries + VERIFY) |
| Auth | `Authorization: Bearer <token>` |

The API is organised by **owner** (a fictional data custodian, modelled on a ministry). Each owner exposes its resources under `/{owner}/open-api/v1`.

| Owner | Full name | Base path | Routes |
|---|---|---|---|
| MOI | Ministry of Interior | `/moi/open-api/v1` | 45 |
| MOH | Ministry of Health | `/moh/open-api/v1` | 27 |
| MOP | Ministry of Planning | `/mop/open-api/v1` | 17 |
| MLVT | Ministry of Labour and Vocational Training | `/mlvt/open-api/v1` | 4 |
| MOSVY | Ministry of Social Affairs, Veterans and Youth Rehabilitation | `/mosvy/open-api/v1` | 14 |
| MOC | Ministry of Commerce | `/moc/open-api/v1` | 20 |
| MOT | Ministry of Tourism | `/mot/open-api/v1` | 5 |
| MISTI | Ministry of Industry, Science, Technology and Innovation | `/misti/open-api/v1` | 13 |
| MEF | Ministry of Economy and Finance | `/mef/open-api/v1` | 11 |
| MOEYS | Ministry of Education, Youth and Sport | `/moeys/open-api/v1` | 7 |
| MPWT | Ministry of Public Works and Transport | `/mpwt/open-api/v1` | 17 |
| VERIFY | Signature verification service | `/verify/open-api/v1` | 2 |

---

## 2. Getting started

### Step 1 — Access & token

- Run the API locally, or use the staging host from its restricted host/network. **Do not expose it to the unauthenticated internet.**
- Every route **except** `/docs` and `/openapi.json` needs a token:
  ```
  Authorization: Bearer <token>
  ```
- **Token types**

  | Token | How you get it | Scope |
  |---|---|---|
  | Team token | Sent privately by the organisers | Every route |
  | Public wiki token | Printed on the wiki | Only the routes in the wiki route list (below); anything else → `403` |
  | Local token | Created with the local API's token CLI | Your local instance |

- Wiki-token routes (from `wiki-token-routes.txt`):
  ```
  /mef/open-api/v1/commercial-documents
  /mpwt/open-api/v1/incidents
  /mpwt/open-api/v1/incidents/{id}
  /mpwt/open-api/v1/roads/{id}/incidents
  ```
- **Security rules:** keep team tokens out of source code, shared URLs and browser code.
- **No CORS headers** are sent → call the API from your **own backend**, not from browser JavaScript.
- The API reads shared fixtures and is read-only → keep any prototype workflow state in your own application/database.

### Step 2 — First call

```bash
curl --fail-with-body \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  "https://sbh-api.tsc.gov.kh/mpwt/open-api/v1/incidents/INCIDENT-0002"
```

- Route: `GET /mpwt/open-api/v1/incidents/{incident_id}`
- `incident_id` is a typed, case-sensitive ID (e.g. `INCIDENT-0002`).

### Step 3 — Read the response

`200 OK`, `Content-Type: application/json`, body = the record:

```json
{
  "id": "INCIDENT-0002",
  "area_id": "GEO-AREA-0003",
  "incident_type": "CLOSURE",
  "latitude": 11.5564,
  "longitude": 104.9297,
  "report_count": 2,
  "reported_at": "2026-12-02T09:00:00+07:00",
  "road_id": "ROAD-SEGMENT-0002",
  "severity": "MEDIUM",
  "status": "VERIFIED",
  "source_owner_id": "ORGANIZATION-0012"
}
```

---

## 3. API conventions

### Route patterns (all `GET`)

| Kind | Pattern | Returns |
|---|---|---|
| LIST | `GET /{owner}/open-api/v1/{resource}` | Paged list envelope |
| ONE | `GET /{owner}/open-api/v1/{resource}/{id}` | Single record |
| LINK | `GET /{owner}/open-api/v1/{resource}/{id}/{related}` | Paged list of records — **from any provider** — that reference the target |

Examples of LINK routes: `/moi/open-api/v1/people/{id}/civil-records`, `/mpwt/open-api/v1/roads/{id}/incidents`, `/mop/open-api/v1/geo-areas/{id}/households`.

### IDs

- Typed IDs: `<TYPE>-NNNN` (exactly four digits), e.g. `PERSON-0001`, `ROAD-SEGMENT-0002`.
- Case-sensitive; must match the entity type of the route (e.g. `^INCIDENT-[0-9]{4}$` on the incident route).
- Generic reference pattern used for external refs (document refs, TINs, plate refs…): `^[A-Z][A-Z0-9-]*-[0-9]{4}$`.

### Common fields & formats

| Convention | Detail |
|---|---|
| `source_owner_id` | Every record has one (`ORGANIZATION-NNNN`). Names the fictional custodian; **it does not grant access.** |
| Dates | `date` = `YYYY-MM-DD`; `date-time` = ISO 8601 with offset, e.g. `2026-12-02T09:00:00+07:00` |
| Periods | `YYYY-MM` (pattern `^\d{4}-(0[1-9]\|1[0-2])$`); academic year `YYYY-YYYY` |
| Money | Decimal **strings**: `^(0\|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$`; `currency` ∈ `KHR`, `USD` |
| Coordinates | WGS84 decimal degrees |
| Khmer / English | Paired fields, e.g. `first_name_kh` / `first_name_en`, `name_kh` / `name_en` |

### Headers

- Request: `Authorization: Bearer <token>`
- Response: `X-Correlation-Id` (quote it when reporting problems); `405` responses include `Allow: GET, HEAD`.

---

## 4. Querying: pagination & filters

### Pagination (LIST and LINK routes)

| Param | Type | Range | Default |
|---|---|---|---|
| `limit` | integer | 1–100 | 20 |
| `offset` | integer | ≥ 0 | 0 |

List envelope — items are sorted by record ID; `total` = matches before paging:

```json
{ "items": [], "total": 0, "limit": 20, "offset": 0 }
```

Next page: keep the same filters and add `limit=20&offset=20`.

### Filters

| Feature | Syntax | Notes |
|---|---|---|
| Exact match | `?field=value` | Also matches a member of a string array (e.g. a person ID in `member_ids`) |
| Multiple values (OR within a field) | `?status=VERIFIED,RESOLVED` | Only where the filter documents comma lists |
| Range | `field[gt]=`, `[gte]`, `[lt]`, `[lte]` | Single value; only on fields that list them, e.g. `total_amount[gte]=3000` |
| Combining | multiple params | AND between params; each name (including each `field[op]`) may appear **once** |

- Filters are defined per route (see §7 and Swagger). A response field is **not** automatically a filter.
- **ONE (record) routes reject any query string.**
- URL-encode `+` as `%2B` (e.g. in date-time offsets). With curl, use `-g` for bracket params, or encode `[` `]` as `%5B` `%5D`.

```bash
# Verified or resolved HIGH-severity incidents reported on/after 1 Dec 2026
curl -g --fail-with-body -H "Authorization: Bearer <YOUR_TOKEN>" \
  "https://sbh-api.tsc.gov.kh/mpwt/open-api/v1/incidents?status=VERIFIED,RESOLVED&severity=HIGH&reported_at[gte]=2026-12-01T00:00:00%2B07:00&limit=50"
```

---

## 5. Errors & troubleshooting

| Status | Meaning | Fix |
|---|---|---|
| Connection error / `404` on every path | Wrong base URL | Use `https://sbh-api.tsc.gov.kh` + owner prefix + documented route |
| `400` (malformed ID) | ID doesn't match the entity's pattern | IDs must match the type and end in 4 digits |
| `400` (query) | Unknown, repeated or invalid params; range operator on an unordered field; out-of-range value; any query on a record route | Check per-route filters; `limit` 1–100, `offset` ≥ 0 |
| `401` | `Authorization` header missing/malformed, or token rejected (rotated/revoked) | Re-copy the full token; ask support for a new team token if needed |
| `403` | Wiki token used outside its route list | Use your team token |
| `404` (unknown ID) | Well-formed ID not in the collection (also on LINK routes when the target ID is absent) | Check against a documented example ID |
| `405` | Wrong HTTP method | Only `GET`/`HEAD` are allowed |

No rate limits are documented.

---

## 6. Route reference

All paths are relative to the owner's base path `/{owner}/open-api/v1`.

### MOI — `/moi/open-api/v1` (45)
```
/people
/people/{id}
/people/{id}/appointments
/people/{id}/birth-notices
/people/{id}/civil-records
/people/{id}/clinical-summaries
/people/{id}/coverages
/people/{id}/education-records
/people/{id}/households
/people/{id}/identity-documents
/people/{id}/identity-verifications
/people/{id}/licenses
/people/{id}/lost-reports
/people/{id}/organizations
/people/{id}/payment-statuses
/people/{id}/practitioners
/people/{id}/referrals
/people/{id}/residences
/people/{id}/service-applications
/people/{id}/shock-events
/people/{id}/vehicles
/households
/households/{id}
/households/{id}/coverages
/households/{id}/identity-documents
/households/{id}/residences
/households/{id}/shock-events
/households/{id}/social-referrals
/residences
/residences/{id}
/civil-records
/civil-records/{id}
/identity-documents
/identity-documents/{id}
/identity-documents/{id}/identity-verifications
/identity-documents/{id}/lost-reports
/identity-verifications
/identity-verifications/{id}
/lost-reports
/lost-reports/{id}
/service-definitions
/service-definitions/{id}
/service-definitions/{id}/service-applications
/service-applications
/service-applications/{id}
```

### MOH — `/moh/open-api/v1` (27)
```
/birth-notices
/birth-notices/{id}
/birth-notices/{id}/civil-records
/facilities
/facilities/{id}
/facilities/{id}/appointments
/facilities/{id}/birth-notices
/facilities/{id}/clinical-summaries
/facilities/{id}/practitioners
/facilities/{id}/referrals
/practitioners
/practitioners/{id}
/practitioners/{id}/appointments
/clinical-summaries
/clinical-summaries/{id}
/clinical-summaries/{id}/referrals
/referrals
/referrals/{id}
/appointments
/appointments/{id}
/coverages
/coverages/{id}
/licenses
/licenses/{id}
/licenses/{id}/practitioners
/event-notifications
/event-notifications/{id}
```

### MOP — `/mop/open-api/v1` (17)
```
/coverages
/coverages/{id}
/geo-areas
/geo-areas/{id}
/geo-areas/{id}/birth-notices
/geo-areas/{id}/civil-records
/geo-areas/{id}/facilities
/geo-areas/{id}/households
/geo-areas/{id}/incidents
/geo-areas/{id}/lost-reports
/geo-areas/{id}/organizations
/geo-areas/{id}/public-alerts
/geo-areas/{id}/residences
/geo-areas/{id}/roads
/geo-areas/{id}/shock-events
/geo-areas/{id}/social-referrals
/geo-areas/{id}/tourism-demand
```

### MLVT — `/mlvt/open-api/v1` (4)
```
/coverages
/coverages/{id}
/payment-statuses
/payment-statuses/{id}
```

### MOSVY — `/mosvy/open-api/v1` (14)
```
/coverages
/coverages/{id}
/shock-events
/shock-events/{id}
/shock-events/{id}/social-referrals
/social-referrals
/social-referrals/{id}
/service-definitions
/service-definitions/{id}
/service-definitions/{id}/service-applications
/service-applications
/service-applications/{id}
/event-notifications
/event-notifications/{id}
```

### MOC — `/moc/open-api/v1` (20)
```
/organizations
/organizations/{id}
/organizations/{id}/commercial-documents
/organizations/{id}/education-records
/organizations/{id}/event-notifications
/organizations/{id}/facilities
/organizations/{id}/identity-verifications
/organizations/{id}/licenses
/organizations/{id}/patents
/organizations/{id}/products
/organizations/{id}/roads
/organizations/{id}/service-definitions
/organizations/{id}/signature-checks
/organizations/{id}/tax-registrations
/organizations/{id}/tax-submissions
/service-definitions
/service-definitions/{id}
/service-definitions/{id}/service-applications
/service-applications
/service-applications/{id}
```

### MOT — `/mot/open-api/v1` (5)
```
/licenses
/licenses/{id}
/licenses/{id}/practitioners
/tourism-demand
/tourism-demand/{id}
```

### MISTI — `/misti/open-api/v1` (13)
```
/licenses
/licenses/{id}
/licenses/{id}/practitioners
/products
/products/{id}
/products/{id}/inspection-notices
/products/{id}/licenses
/products/{id}/product-batches
/product-batches
/product-batches/{id}
/product-batches/{id}/inspection-notices
/inspection-notices
/inspection-notices/{id}
```

### MEF — `/mef/open-api/v1` (11)
```
/tax-registrations
/tax-registrations/{id}
/tax-registrations/{id}/patents
/commercial-documents
/commercial-documents/{id}
/commercial-documents/{id}/commercial-documents
/commercial-documents/{id}/tax-submissions
/tax-submissions
/tax-submissions/{id}
/patents
/patents/{id}
```

### MOEYS — `/moeys/open-api/v1` (7)
```
/education-records
/education-records/{id}
/service-definitions
/service-definitions/{id}
/service-definitions/{id}/service-applications
/service-applications
/service-applications/{id}
```

### MPWT — `/mpwt/open-api/v1` (17)
```
/vehicles
/vehicles/{id}
/roads
/roads/{id}
/roads/{id}/incidents
/roads/{id}/public-alerts
/incidents
/incidents/{id}
/public-alerts
/public-alerts/{id}
/service-definitions
/service-definitions/{id}
/service-definitions/{id}/service-applications
/service-applications
/service-applications/{id}
/event-notifications
/event-notifications/{id}
```

### VERIFY — `/verify/open-api/v1` (2)
```
/signature-checks
/signature-checks/{id}
```

> Shared resources (Coverage, License, ServiceDefinition, ServiceApplication, EventNotification) appear under several owners; each owner's route serves **that owner's** records.

---

## 7. Filter reference (per entity)

All filters are exact match and accept comma lists unless noted. "contains" = matches an element of an array field. "range" = also supports `[gt] [gte] [lt] [lte]`. Every list route also accepts `limit` and `offset`.

| Entity | Filters |
|---|---|
| Person | `identity_status`, `civil_registration_status` |
| Household | `member_ids` (contains), `area_id`, `status` |
| Residence | `person_id`, `household_id`, `area_id`, `status` |
| CivilRecord | `record_type`, `person_id`, `related_person_id`, `birth_notice_id`, `registration_area_id`, `status` |
| IdentityDocument | `person_id`, `document_type`, `status`, `household_id` |
| IdentityVerification | `person_id`, `identity_document_id`, `requester_id`, `check_type` |
| LostReport | `person_id`, `document_id`, `area_id`, `status` |
| BirthNotice | `child_id`, `parent_id`, `facility_id`, `area_id`, `status`, `guardian_id` |
| Facility | `organization_id`, `facility_type`, `area_id` |
| Practitioner | `facility_id`, `license_id`, `person_id` |
| ClinicalSummary | `person_id`, `facility_id` |
| Referral | `person_id`, `from_facility_id`, `to_facility_id`, `clinical_summary_id`, `status` |
| Appointment | `facility_id`, `person_id`, `practitioner_id`, `status` |
| Coverage | `programme_code`, `person_id`, `household_id`, `status` |
| GeoArea | `code`, `level`, `parent_code` |
| PaymentStatus | `person_id`, `program`, `status` |
| ShockEvent | `person_id`, `household_id`, `area_id`, `event_type` |
| SocialReferral | `shock_event_id`, `household_id`, `area_id`, `priority`, `status` |
| Organization | `kind`, `area_id`, `status`, `owner_id` |
| License | `holder_type`, `holder_id`, `license_type`, `expiry_date` (range), `status`, `issuing_authority_id` |
| TourismDemand | `area_id`, `period` (range; fixed-width string order) |
| Product | `manufacturer_id`, `importer_id`, `registration_status` |
| ProductBatch | `product_id`, `status` |
| InspectionNotice | `product_id`, `batch_id`, `notice_type`, `status` |
| TaxRegistration | `organization_id`, `status` |
| CommercialDocument | `document_type`, `supplier_id`, `buyer_id`, `related_document_ids` (contains), `total_amount` (range), `status`, `issuer_id`, `verification_authority_id` |
| TaxSubmission | `organization_id`, `document_ids` (contains), `period` (range), `direction`, `status` |
| Patent | `company_single_id`, `tax_registration_id`, `status` |
| EducationRecord | `person_id`, `record_type`, `institution_id`, `result`, `record_authority_id` |
| Vehicle | `owner_id`, `vehicle_type`, `status`, `body_type`, `energy_type`, `inspection_status` |
| RoadSegment | `area_id`, `authority_id`, `status` |
| Incident | `incident_type`, `road_id`, `area_id`, `reported_at` (range), `severity`, `status` |
| PublicAlert | `alert_type`, `area_id`, `road_id`, `status`, `severity` |
| ServiceDefinition | `provider_id`, `service_type` |
| ServiceApplication | `service_id`, `applicant_id`, `related_person_id`, `status` |
| EventNotification | `event_type`, `source_id` |
| SignatureCheck | `issuer_id`, `result` |

> Swagger UI is the source of truth for per-route filters.

---

## 8. Semantic catalogue (data model)

### 8.1 Record counts (served by the API)

| Owner | Entity | Count |
|---|---|---|
| MOI | Person | 172 |
| MOI | Household | 82 |
| MOI | Residence | 82 |
| MOI | CivilRecord | 34 |
| MOI | IdentityDocument | 175 |
| MOI | IdentityVerification | 42 |
| MOI | LostReport | 25 |
| MOI | ServiceDefinition | 12 |
| MOI | ServiceApplication | 69 |
| | **MOI subtotal** | **693** |
| MOH | BirthNotice | 31 |
| MOH | Facility | 27 |
| MOH | Practitioner | 25 |
| MOH | ClinicalSummary | 27 |
| MOH | Referral | 27 |
| MOH | Appointment | 36 |
| MOH | Coverage | 39 |
| MOH | License | 20 |
| MOH | EventNotification | 10 |
| | **MOH subtotal** | **242** |
| MOP | Coverage | 61 |
| MOP | GeoArea | 30 |
| | **MOP subtotal** | **91** |
| MLVT | Coverage | 29 |
| MLVT | PaymentStatus | 25 |
| | **MLVT subtotal** | **54** |
| MOSVY | Coverage | 26 |
| MOSVY | ShockEvent | 25 |
| MOSVY | SocialReferral | 25 |
| MOSVY | ServiceDefinition | 5 |
| MOSVY | ServiceApplication | 50 |
| MOSVY | EventNotification | 8 |
| | **MOSVY subtotal** | **139** |
| MOC | Organization | 52 |
| MOC | ServiceDefinition | 4 |
| MOC | ServiceApplication | 24 |
| | **MOC subtotal** | **80** |
| MOT | License | 9 |
| MOT | TourismDemand | 25 |
| | **MOT subtotal** | **34** |
| MISTI | License | 42 |
| MISTI | Product | 28 |
| MISTI | ProductBatch | 28 |
| MISTI | InspectionNotice | 25 |
| | **MISTI subtotal** | **123** |
| MEF | TaxRegistration | 25 |
| MEF | CommercialDocument | 61 |
| MEF | TaxSubmission | 31 |
| MEF | Patent | 50 |
| | **MEF subtotal** | **167** |
| MOEYS | EducationRecord | 125 |
| MOEYS | ServiceDefinition | 4 |
| MOEYS | ServiceApplication | 65 |
| | **MOEYS subtotal** | **194** |
| MPWT | Vehicle | 25 |
| MPWT | RoadSegment | 25 |
| MPWT | Incident | 29 |
| MPWT | PublicAlert | 26 |
| MPWT | ServiceDefinition | 4 |
| MPWT | ServiceApplication | 9 |
| MPWT | EventNotification | 10 |
| | **MPWT subtotal** | **128** |
| VERIFY | SignatureCheck | 27 |
| | **TOTAL** | **1,972** |

**Dataset-only types** (in the download, not served by the API): DataIssue (28), AuthAssertion (26), Consent (28), EventReceipt (28), AuditEntry (27).

**Profiles & overlays** (no routes; merged into base records by the API):

| Record | Count | Effect |
|---|---|---|
| VehicleProfile | 25 | Merged into Vehicle |
| RoadProfile | 25 | Merged into RoadSegment |
| CompanyProfile | 25 | Merged into Organization |
| PersonName | 172 | Merged into Person; `full_name` / `full_name_kh` are composed from it |
| GeoOrigin | 5 | Maps RoadSegment/Incident coordinates to a named area |
| LabelOverlay | 100 | Replaces placeholder text in text fields of several entities |

### 8.2 Relationship map

```
Organization ◄── source_owner_id (every entity)
Person ◄── Household.member_ids, Residence, CivilRecord, IdentityDocument, IdentityVerification,
           LostReport, BirthNotice(child/parent/guardian), Practitioner, ClinicalSummary, Referral,
           Appointment, Coverage, PaymentStatus, ShockEvent, Organization.owner_id, License(holder),
           EducationRecord, Vehicle.owner_id, ServiceApplication(applicant/related)
GeoArea ◄── Household, Residence, CivilRecord, LostReport, BirthNotice, Facility, ShockEvent,
            SocialReferral, Organization, TourismDemand, RoadSegment, Incident, PublicAlert
Household ◄── Residence, IdentityDocument, Coverage, ShockEvent, SocialReferral
IdentityDocument ◄── IdentityVerification, LostReport
BirthNotice ◄── CivilRecord.birth_notice_id
Facility ◄── BirthNotice, Practitioner, ClinicalSummary, Referral(from/to), Appointment
ClinicalSummary ◄── Referral
Practitioner ◄── Appointment
License ◄── Practitioner.license_id
ShockEvent ◄── SocialReferral
Product ◄── ProductBatch, InspectionNotice, License(holder)
ProductBatch ◄── InspectionNotice.batch_id
TaxRegistration ◄── Patent
CommercialDocument ◄── CommercialDocument.related_document_ids, TaxSubmission.document_ids
RoadSegment ◄── Incident.road_id, PublicAlert.road_id
ServiceDefinition ◄── ServiceApplication.service_id
```

### 8.3 Entity schemas

Legend: **Req** Y = required, N = optional. `ORG` = `^ORGANIZATION-[0-9]{4}$`; `REF` = `^[A-Z][A-Z0-9-]*-[0-9]{4}$`; `MONEY` = `^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$`. Every entity also has `source_owner_id` (string, Y, `ORG` → Organization), omitted from the tables below unless relevant.

---

#### MOI

**Person** — `^PERSON-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | `PERSON-NNNN` | |
| full_name | string | Y | composed by API | |
| full_name_kh | string | N | composed by API | |
| last_name_kh, first_name_kh | string | N | | |
| last_name_en, first_name_en | string | N | | |
| dob | date | Y | | |
| gender | string | N | `F`, `M`, `UNSPECIFIED` | |
| identity_status | string | Y | `VERIFIED`, `UNVERIFIED`, `REVOKED` | |
| civil_registration_status | string | Y | `NOT_REGISTERED`, `REGISTERED`, `UNKNOWN` | |
| assigned_identity_ref | string | N | `^ASSIGNED-ID-[0-9]{4}$` | |

**Household** — `^HOUSEHOLD-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| household_id | string | Y | `HOUSEHOLD-NNNN` (note: key is `household_id`, not `id`) | |
| member_ids | string[] | Y | `PERSON-NNNN` | Person |
| area_id | string | Y | `GEO-AREA-NNNN` | GeoArea |
| status | string | Y | `ACTIVE`, `CLOSED` | |
| relationships | object[] | N | | |

**Residence** — `^RESIDENCE-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| household_id | string | N | | Household |
| area_id | string | Y | | GeoArea |
| valid_from | date | Y | | |
| valid_to | date | N | | |
| status | string | Y | `ACTIVE`, `CLOSED`, `PENDING` | |

**CivilRecord** — `^CIVIL-RECORD-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| record_type | string | Y | `BIRTH`, `MARRIAGE` | |
| person_id | string | Y | | Person |
| related_person_id | string | N | | Person |
| birth_notice_id | string | N | | BirthNotice |
| registration_area_id | string | Y | | GeoArea |
| registered_on | date | N | | |
| certificate_ref | string | N | `REF` | |
| status | string | Y | `PENDING`, `REGISTERED`, `CORRECTED`, `REVOKED` | |

**IdentityDocument** — `^IDENTITY-DOCUMENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| document_type | string | Y | `NATIONAL_ID`, `PASSPORT`, `FAMILY_BOOK`, `RESIDENCE_BOOK` | |
| document_ref | string | Y | `REF` | |
| issued_date | date | Y | | |
| expired_date | date | N | | |
| status | string | Y | `VALID`, `LOST`, `REVOKED`, `EXPIRED` | |
| household_id | string | N | | Household |

**IdentityVerification** — `^IDENTITY-VERIFICATION-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| identity_document_id | string | Y | | IdentityDocument |
| requester_id | string | Y | `ORG` | Organization |
| check_type | string | Y | `INFO`, `INFO_FACE`, `INFO_FACE_IDCARD`, `INFO_IDCARD_LIVENESS` | |
| checked_at | date-time | Y | | |
| score | number | Y | | |
| incorrect_fields | string[] | Y | `id_number`, `first_name_kh`, `last_name_kh`, `first_name_en`, `last_name_en`, `gender`, `dob`, `issued_date`, `expired_date` | |
| face_moi_score | number | N | | |
| face_document_score | number | N | | |
| liveness_score | number | N | | |

**LostReport** — `^LOST-REPORT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| document_id | string | Y | | IdentityDocument |
| area_id | string | Y | | GeoArea |
| reported_at | date-time | Y | | |
| status | string | Y | `REPORTED`, `VERIFIED`, `REJECTED`, `FORWARDED` | |

---

#### MOH

**BirthNotice** — `^BIRTH-NOTICE-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| child_id | string | Y | | Person |
| parent_id | string | Y | | Person |
| guardian_id | string | N | | Person |
| facility_id | string | Y | | Facility |
| birth_date | date | Y | | |
| notice_date | date | Y | | |
| area_id | string | Y | | GeoArea |
| status | string | Y | `REPORTED`, `ACKNOWLEDGED`, `CORRECTED` | |

**Facility** — `^FACILITY-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| organization_id | string | Y | | Organization |
| facility_name | string | Y | | |
| facility_type | string | Y | `HEALTH_CENTER`, `HOSPITAL`, `CLINIC` | |
| area_id | string | Y | | GeoArea |
| programs | string[] | Y | `NSSF`, `HEF`, `PRIVATE` | |

**Practitioner** — `^PRACTITIONER-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| display_name | string | Y | | |
| facility_id | string | Y | | Facility |
| specialty | string | Y | | |
| license_id | string | Y | | License |
| person_id | string | Y | | Person |

**ClinicalSummary** — `^CLINICAL-SUMMARY-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| facility_id | string | Y | | Facility |
| record_date | date | Y | | |
| blood_group | string | N | `A_POS`, `A_NEG`, `B_POS`, `B_NEG`, `AB_POS`, `AB_NEG`, `O_POS`, `O_NEG`, `UNKNOWN` | |
| allergies | string | N | | |
| vaccination_summary | string | N | | |
| follow_up_on | date | N | | |

**Referral** — `^REFERRAL-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| from_facility_id | string | Y | | Facility |
| to_facility_id | string | N | | Facility |
| clinical_summary_id | string | Y | | ClinicalSummary |
| status | string | Y | `ISSUED`, `ACCEPTED`, `COMPLETED`, `CANCELLED` | |

**Appointment** — `^APPOINTMENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| facility_id | string | Y | | Facility |
| person_id | string | N | | Person |
| practitioner_id | string | N | | Practitioner |
| appointment_time | date-time | Y | | |
| queue_minutes | integer | N | | |
| status | string | Y | `AVAILABLE`, `BOOKED`, `COMPLETED`, `CANCELLED` | |

---

#### MOP

**GeoArea** — `^GEO-AREA-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| code | string | Y | `^AREA-[0-9]{4}$` | |
| level | string | Y | `PROVINCE`, `DISTRICT`, `COMMUNE`, `VILLAGE` | |
| name_kh | string | Y | | |
| name_en | string | N | | |
| parent_code | string | N | `AREA-NNNN` | GeoArea (by code) |
| code_list_version | string | Y | `GEO-0.2` | |

---

#### MLVT

**PaymentStatus** — `^PAYMENT-STATUS-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| program | string | Y | `NSSF` | |
| amount | string | Y | `MONEY` | |
| currency | string | Y | `KHR`, `USD` | |
| status | string | Y | `PENDING`, `PAID`, `FAILED` | |
| payment_ref | string | Y | `REF` | |

---

#### MOSVY

**ShockEvent** — `^SHOCK-EVENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| household_id | string | N | | Household |
| area_id | string | Y | | GeoArea |
| event_type | string | Y | `RETURNEE`, `FLOOD`, `JOB_LOSS`, `OTHER` | |
| occurred_on | date | Y | | |
| source_ref | string | Y | `REF` | |

**SocialReferral** — `^SOCIAL-REFERRAL-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| shock_event_id | string | N | | ShockEvent |
| household_id | string | Y | | Household |
| area_id | string | Y | | GeoArea |
| priority | string | Y | `LOW`, `MEDIUM`, `HIGH` | |
| status | string | Y | `PENDING_REVIEW`, `APPROVED`, `REFERRED`, `CLOSED`, `REJECTED` | |

---

#### MOC

**Organization** — `^ORGANIZATION-[0-9]{4}$` (CompanyProfile merged in)

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| legal_name | string | Y | | |
| kind | string | Y | `BUSINESS`, `GOVERNMENT`, `EDUCATION`, `HEALTH_PROVIDER`, `OTHER` | |
| area_id | string | Y | | GeoArea |
| status | string | Y | `ACTIVE`, `INACTIVE`, `UNKNOWN` | |
| company_registration_number | string | N | `REF` | |
| company_type_code | string | N | `PRIVATE_LIMITED`, `PUBLIC_LIMITED`, `FOREIGN_BRANCH`, `REPRESENTATIVE_OFFICE`, `SOLE_PROPRIETORSHIP`, `GENERAL_PARTNERSHIP`, `LIMITED_PARTNERSHIP` | |
| company_registration_date | date | N | | |
| company_telephone_number | string | N | `^\+855 [0-9]{2} [0-9]{3} [0-9]{3,4}$` | |
| company_email | string | N | `.example` domains only | |
| company_address.region_code | string | N | `AREA-NNNN` | |
| company_address.house / .street | string | N | | |
| owner_id | string | N | | Person |
| business_objectives | object[] | N | ISIC Rev.4 activities | |
| main_business_activity.code | string | N | `3290`, `4690`, `4719`, `5510` (ISIC Rev.4) | |
| main_business_activity.description_en / description_kh | string | N | | |

---

#### MOT

**TourismDemand** — `^TOURISM-DEMAND-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| area_id | string | Y | | GeoArea |
| period | string | Y | `YYYY-MM` | |
| trip_count | integer | Y | | |

---

#### MISTI

**Product** — `^PRODUCT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| product_name | string | Y | | |
| manufacturer_id | string | Y | `ORG` | Organization |
| importer_id | string | N | `ORG` | Organization |
| product_code | string | Y | `REF` | |
| registration_status | string | Y | `ON_RECORD`, `NO_RECORD`, `REVOKED`, `UNKNOWN` | |

**ProductBatch** — `^PRODUCT-BATCH-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| product_id | string | Y | | Product |
| batch_ref | string | Y | `REF` | |
| manufactured_on | date | Y | | |
| expires_on | date | N | | |
| status | string | Y | `ON_RECORD`, `RECALLED`, `UNKNOWN` | |

**InspectionNotice** — `^INSPECTION-NOTICE-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| product_id | string | N | | Product |
| batch_id | string | N | | ProductBatch |
| notice_type | string | Y | `RECALL`, `SAFETY_ALERT`, `SUSPECT_REPORT` | |
| issued_on | date | Y | | |
| status | string | Y | `OPEN`, `RESOLVED`, `UNKNOWN` | |

---

#### MEF

**TaxRegistration** — `^TAX-REGISTRATION-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| organization_id | string | Y | | Organization |
| tin | string | Y | `REF` | |
| status | string | Y | `ACTIVE`, `INACTIVE`, `UNKNOWN` | |

**CommercialDocument** — `^COMMERCIAL-DOCUMENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| document_type | string | Y | `INVOICE`, `PURCHASE_ORDER`, `DELIVERY_NOTE`, `RECEIPT` | |
| document_ref | string | Y | `REF` | |
| supplier_id | string | Y | `ORG` | Organization |
| buyer_id | string | Y | `ORG` | Organization |
| issuer_id | string | Y | `ORG` | Organization |
| verification_authority_id | string | N | `ORG` | Organization |
| related_document_ids | string[] | N | `COMMERCIAL-DOCUMENT-NNNN` | CommercialDocument |
| issued_on | date | Y | | |
| currency | string | Y | `KHR`, `USD` | |
| lines | object[] | Y | line items | |
| net_amount | string | Y | `MONEY` | |
| tax_amount | string | Y | `MONEY` | |
| total_amount | string | Y | `MONEY` | |
| status | string | Y | `DRAFT`, `VERIFIED`, `REJECTED`, `VOID` | |

**TaxSubmission** — `^TAX-SUBMISSION-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| organization_id | string | Y | | Organization |
| document_ids | string[] | Y | | CommercialDocument |
| period | string | Y | `YYYY-MM` | |
| direction | string | Y | `PURCHASE`, `SALE` | |
| status | string | Y | `DRAFT`, `SUBMITTED`, `ACCEPTED`, `REJECTED` | |

**Patent** — `^PATENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| company_single_id | string | Y | `ORG` | Organization |
| tax_registration_id | string | Y | | TaxRegistration |
| tin | string | Y | `REF` | |
| patent_year | integer | Y | | |
| issued_date | date | Y | | |
| valid_until | date | Y | | |
| main_business_activity | string | Y | `3290`, `4690`, `4719`, `5510` | |
| status | string | Y | `ACTIVE`, `EXPIRED`, `REVOKED` | |

---

#### MOEYS

**EducationRecord** — `^EDUCATION-RECORD-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| person_id | string | Y | | Person |
| record_type | string | Y | `BACII`, `ENROLLMENT` | |
| institution_id | string | Y | `ORG` | Organization |
| record_authority_id | string | Y | `ORG` | Organization |
| exam_ref | string | N | `REF` | |
| academic_year | string | Y | `YYYY-YYYY` | |
| result | string | Y | `PASS`, `FAIL`, `ENROLLED`, `NOT_ENROLLED`, `UNKNOWN` | |
| grade | string | N | | |

---

#### MPWT

**Vehicle** — `^VEHICLE-[0-9]{4}$` (VehicleProfile merged in)

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| registration_ref | string | Y | `REF` | |
| owner_id | string | Y | | Person |
| vehicle_type | string | Y | `CAR`, `MOTORCYCLE`, `OTHER` | |
| status | string | Y | `REGISTERED`, `SUSPENDED`, `TRANSFER_PENDING` | |
| plate_number | string | N | `^[0-9][A-Z]{1,2}-[0-9]{4}$` | |
| vin_number | string | N | `^[A-HJ-NPR-Z0-9]{17}$` | |
| body_type | string | N | `SEDAN`, `SUV`, `PICK_UP`, `TRUCK` (absent for motorcycles) | |
| color, brand, model | string | N | | |
| manufactured_date | date | N | | |
| energy_type | string | N | `GASOLINE`, `DIESEL`, `HYBRID`, `EV` | |
| load_capacity_kg | integer | N | | |
| total_passenger | integer | N | | |
| inspection_issued_date | date | N | | |
| inspection_expired_date | date | N | | |
| inspection_status | string | N | `GOOD`, `MODERATE`, `BAD` | |

**RoadSegment** — `^ROAD-SEGMENT-[0-9]{4}$` (route name: `roads`; RoadProfile merged in)

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| road_id | string | Y | `ROAD-SEGMENT-NNNN` (note: key is `road_id`) | |
| road_name | string | Y | | |
| area_id | string | Y | | GeoArea |
| authority_id | string | Y | `ORG` | Organization |
| road_number | string | N | `^R[0-9]{3}$` | |
| total_lanes | integer | N | | |
| uni_direction | boolean | N | | |
| length_km | number | N | great-circle start→end distance | |
| region_address_codes | string[] | N | `AREA-NNNN` (segment area up to province) | |
| status | string | N | `ACTIVE`, `INACTIVE` | |
| starting_geo_location.latitude / .longitude | number | Y | WGS84 | |
| ending_geo_location.latitude / .longitude | number | Y | WGS84 | |

**Incident** — `^INCIDENT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| incident_type | string | Y | `POTHOLE`, `CLOSURE`, `FLOOD`, `FIRE` | |
| road_id | string | N | | RoadSegment |
| area_id | string | Y | | GeoArea |
| latitude, longitude | number | Y | | |
| reported_at | date-time | Y | | |
| severity | string | Y | `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN` | |
| report_count | integer | Y | deduplicated count | |
| status | string | Y | `REPORTED`, `VERIFIED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED` | |

**PublicAlert** — `^PUBLIC-ALERT-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| alert_type | string | Y | `WEATHER`, `FLOOD`, `ROAD_WORK`, `EVENT`, `FIRE` | |
| area_id | string | Y | | GeoArea |
| road_id | string | N | | RoadSegment |
| title | string | Y | | |
| starts_at | date-time | Y | | |
| ends_at | date-time | N | | |
| status | string | Y | `ACTIVE`, `CANCELLED`, `EXPIRED` | |
| severity | string | Y | `INFO`, `WATCH`, `WARNING` | |

---

#### VERIFY

**SignatureCheck** — `^SIGNATURE-CHECK-[0-9]{4}$`

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| document_ref | string | Y | `REF` | |
| issuer_id | string | Y | `ORG` | Organization |
| checked_at | date-time | Y | | |
| result | string | Y | `VALID`, `INVALID`, `UNKNOWN`, `EXPIRED` | |

---

#### Shared (multi-owner) entities

**Coverage** — `^COVERAGE-[0-9]{4}$` — MOH 39, MOP 61, MLVT 29, MOSVY 26

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| programme_code | string | Y | `IDPOOR`, `NSSF`, `HEF`, `FAMILY_PACKAGE` | |
| person_id | string | N | | Person |
| household_id | string | N | | Household |
| status | string | Y | `ELIGIBLE`, `NOT_ELIGIBLE`, `UNKNOWN`, `PENDING`, `EXPIRED` | |
| assessed_on | date | Y | | |
| valid_until | date | N | | |
| program_record_ref | string | Y | `^COVERAGE-REF-[0-9]{4}$` | |
| basis | string | Y | `HOUSEHOLD_ASSESSMENT`, `MEMBER_COVERAGE`, `HEALTH_EQUITY_ASSESSMENT`, `FAMILY_BENEFIT_ASSESSMENT` | |

**License** — `^LICENSE-[0-9]{4}$` — MOH 20, MOT 9, MISTI 42

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| holder_type | string | Y | `ORGANIZATION`, `PERSON`, `PRODUCT` | |
| holder_id | string | Y | `REF` | Person / Organization / Product |
| license_type | string | Y | `TOURISM`, `DOCTOR`, `CLINIC`, `PRODUCT`, `OTHER` | |
| license_number | string | Y | `REF` | |
| issued_date | date | Y | | |
| expiry_date | date | Y | | |
| status | string | Y | `ACTIVE`, `SUSPENDED`, `EXPIRED`, `REVOKED` | |
| issuing_authority_id | string | Y | `ORG` — must equal the source custodian | Organization |

**ServiceDefinition** — `^SERVICE-DEFINITION-[0-9]{4}$` — MOI 12, MOSVY 5, MOC 4, MOEYS 4, MPWT 4

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| service_name | string | Y | | |
| provider_id | string | Y | `ORG` | Organization |
| service_type | string | Y | `BIRTH`, `RESIDENCE`, `SCHOLARSHIP`, `VEHICLE_TRANSFER`, `ID_REPLACEMENT`, `BUSINESS`, `OTHER` | |
| required_evidence | string[] | Y | evidence types (not documents) | |

**ServiceApplication** — `^SERVICE-APPLICATION-[0-9]{4}$` — MOI 69, MOSVY 50, MOC 24, MOEYS 65, MPWT 9

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| service_id | string | Y | | ServiceDefinition |
| applicant_id | string | Y | | Person |
| related_person_id | string | N | | Person |
| related_record_id | string | N | `REF` | any |
| related_record_type | string | N | | |
| submitted_at | date-time | Y | | |
| status | string | Y | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `COMPLETED` | |

**EventNotification** — `^EVENT-NOTIFICATION-[0-9]{4}$` — MOH 10, MOSVY 8, MPWT 10

| Field | Type | Req | Values / pattern | → |
|---|---|---|---|---|
| id | string | Y | | |
| event_type | string | Y | `BIRTH_REPORTED`, `CIVIL_RECORD_CORRECTED`, `STATUS_CHANGED`, `RESIDENCE_CHANGED`, `INCIDENT_UPDATED`, `SHOCK_RECORDED`, `DATA_CORRECTED`, `LICENSE_CHANGED` | |
| source_id | string | Y | `ORG` | Organization |
| subject_type | string | Y | | |
| subject_ref | string | Y | `REF` | |
| subject_version | integer | Y | committed subject version | |
| occurred_at | date-time | Y | | |
| correlation_id | string | Y | `REF` | |

---

## 9. Synthetic datasets (offline download)

Use the files for offline work, seeding a local DB or previewing record shapes. **They are not needed to use the API.**

| Item | Value |
|---|---|
| Name | CamDX Synthetic Dataset v1.0 "នំផ្លែអាយ" |
| Source records | 2,461 (incl. profiles & overlays) |
| API-served records | 1,972 across 37 entities |
| `schemaVersion` | 0.2 |
| `asOf` | `2026-12-02T09:00:00+07:00` |
| Licence | Not stated |

| Format | Size | URL | SHA-256 |
|---|---|---|---|
| JSON | 166 KB | <https://sbh-wiki.tsc.gov.kh/datasets/camdx-dataset-v1.0-json.zip> | `ec7d5b998ff55223e9a2eabb03072d07f843b6e71068167f0f46aa14bcb67808` |
| CSV | 158 KB | <https://sbh-wiki.tsc.gov.kh/datasets/camdx-dataset-v1.0-csv.zip> | `5bd2a97dcc47f186ff72bb9e1ab59a5f2e852da74bcf4590dbd48e7dd455d2de` |

Verify after download:

```bash
sha256sum camdx-dataset-v1.0-json.zip   # compare with the table above
```

**Archive layout**

```
manifest.json                       # record counts + SHA-256 of every file
schemas/                            # per-entity schemas (field definitions)
sources/<source-organization-id>/<Entity>.json   # or .csv
```

- JSON files are arrays and are the **canonical** form.
- Offline IDs keep a fixture prefix — they are **not** API IDs.
- CSV: UTF-8 **with BOM**; columns follow each schema's field order; nested values are JSON text; empty cell = absent.

---

## 10. Practical example: eKYC with CamDigiKey

Shows how an app can verify a citizen's identity through CamDigiKey → CamDX → MOI **without keeping a copy of the ID document**. Payloads are illustrative only — **the live verify call is not part of the read-only sandbox.** (Consent, AuthAssertion and AuditEntry exist only in the dataset download.)

| # | Step | Data object | Key content |
|---|---|---|---|
| 1 | Sign up | form JSON | name, DOB, `document_ref` (e.g. `<national_id_number>`), selfie |
| 2 | Sign in | AuthAssertion (CamDigiKey) | `subject_id`, `role` |
| 3 | Consent | Consent | `status: GRANTED`, `purpose`, `allowed_fields`, expiry — **no check runs without it** |
| 4 | Verify request | request | `consent_id`, `check_type: INFO_FACE`, details, selfie |
| 5 | Audit | AuditEntry (CamDX) | actor, requester, purpose, consent, decision |
| 6 | Result | IdentityVerification | `score`, `incorrect_fields`, `face_moi_score` — no MOI photo, address or family data returned |
| 7 | Storage | your app | keep status, `verification_id`, `consent_id`; set `face` to `null`; store **no** ID copy |

**Verification levels**

| `check_type` | Adds | Extra result field |
|---|---|---|
| `INFO` | Identity details only | `score`, `incorrect_fields` |
| `INFO_FACE` | Selfie matched to MOI photo | `face_moi_score` |
| `INFO_FACE_IDCARD` | ID-card image | `face_document_score` |
| `INFO_IDCARD_LIVENESS` | Live face (liveness) check | `liveness_score` |

To explore results in the sandbox, read existing `IdentityVerification` records:

```bash
curl --fail-with-body -H "Authorization: Bearer <TEAM_TOKEN>" \
  "https://sbh-api.tsc.gov.kh/moi/open-api/v1/identity-verifications?check_type=INFO_FACE&limit=5"
```

---

## 11. Technical support

- **Contact:** the event technical reviewer, via the organiser channel.
- **Hours / escalation:** to be published at release.
- **When reporting a problem include:** team name · HTTP method and route · approximate time + time zone · HTTP status (or connection error) · `X-Correlation-Id` response header (if any).
- **Never send** tokens, other credentials or real personal data.

See §5 for the error table.

---

## 12. Quick-start code snippets

*(These snippets are not from the wiki; they are written to match the documented API behaviour.)*

### Python — paged fetch with filters

```python
import os, requests

BASE = "https://sbh-api.tsc.gov.kh"
TOKEN = os.environ["CAMDX_TOKEN"]          # never hard-code team tokens
S = requests.Session()
S.headers["Authorization"] = f"Bearer {TOKEN}"

def get_one(owner, resource, rid):
    r = S.get(f"{BASE}/{owner}/open-api/v1/{resource}/{rid}", timeout=15)
    r.raise_for_status()
    return r.json()

def get_all(owner, path, **filters):
    """Iterate every item of a LIST or LINK route."""
    offset = 0
    while True:
        params = {**filters, "limit": 100, "offset": offset}
        r = S.get(f"{BASE}/{owner}/open-api/v1/{path}", params=params, timeout=15)
        if not r.ok:
            raise RuntimeError(f"{r.status_code} {r.text} corr={r.headers.get('X-Correlation-Id')}")
        page = r.json()
        yield from page["items"]
        offset += page["limit"]
        if offset >= page["total"]:
            break

# Examples
incident = get_one("mpwt", "incidents", "INCIDENT-0002")
high = list(get_all("mpwt", "incidents", severity="HIGH", status="VERIFIED,IN_PROGRESS"))
road_incidents = list(get_all("mpwt", f"roads/{incident['road_id']}/incidents"))
big_invoices = list(get_all("mef", "commercial-documents",
                            document_type="INVOICE", **{"total_amount[gte]": "3000"}))
```

### Node.js (backend only — the API has no CORS)

```js
const BASE = "https://sbh-api.tsc.gov.kh";
const headers = { Authorization: `Bearer ${process.env.CAMDX_TOKEN}` };

async function list(owner, path, params = {}) {
  const qs = new URLSearchParams({ limit: 100, offset: 0, ...params });
  const res = await fetch(`${BASE}/${owner}/open-api/v1/${path}?${qs}`, { headers });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()} corr=${res.headers.get("x-correlation-id")}`);
  return res.json(); // { items, total, limit, offset }
}

const { items } = await list("mop", "geo-areas", { level: "PROVINCE" });
```

### Useful cross-ministry journeys

| Use case | Calls |
|---|---|
| Citizen 360° | `/moi/.../people/{id}` → `/people/{id}/identity-documents`, `/coverages`, `/education-records`, `/vehicles`, `/payment-statuses` |
| Household social-protection check | `/moi/.../households/{id}` → `/households/{id}/coverages`, `/shock-events`, `/social-referrals` |
| Birth → civil registration | `/moh/.../birth-notices/{id}` → `/birth-notices/{id}/civil-records` |
| Business due diligence | `/moc/.../organizations/{id}` → `/organizations/{id}/tax-registrations`, `/patents`, `/licenses`, `/commercial-documents`, `/signature-checks` |
| Product safety | `/misti/.../products/{id}` → `/product-batches`, `/inspection-notices`, `/licenses` |
| Road situational map | `/mop/.../geo-areas/{id}/roads` → `/mpwt/.../roads/{id}/incidents`, `/roads/{id}/public-alerts` |
| Invoice reconciliation | `/mef/.../commercial-documents/{id}/commercial-documents` and `/tax-submissions` |

---

## 13. Links

| Resource | URL |
|---|---|
| Wiki home | <https://sbh-wiki.tsc.gov.kh/> |
| Getting Started | <https://sbh-wiki.tsc.gov.kh/getting-started/> |
| API Explorer | <https://sbh-wiki.tsc.gov.kh/api-explorer/> |
| Semantic Catalogue | <https://sbh-wiki.tsc.gov.kh/catalogue/> |
| Synthetic Datasets | <https://sbh-wiki.tsc.gov.kh/datasets/> |
| Practical Examples | <https://sbh-wiki.tsc.gov.kh/examples/> |
| Technical Support | <https://sbh-wiki.tsc.gov.kh/support/> |
| Wiki-token route list | <https://sbh-wiki.tsc.gov.kh/wiki-token-routes.txt> |
| Swagger UI | <https://sbh-api.tsc.gov.kh/docs> |
| OpenAPI 3.1 JSON | <https://sbh-api.tsc.gov.kh/openapi.json> |