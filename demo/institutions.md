# Demo institutions (seed data)

Loaded from `backend/seed/institutions.json` into the database at startup. Passcodes are **demo only**.

**Government approval decides what each type of institution receives** (the table below, enforced on the server in `backend/app/institutions.py`, `service.shared_view` and `backend/app/extras.py`). The citizen does not choose items. An institution scans the citizen's rotating QR, sees its slice for a short visit (10 minutes), and the citizen can see every scan and end an open visit.

| Code | Type | Ministry | Name | Passcode | Sees | Good demo person (card in `demo/id-cards/`) |
|---|---|---|---|---|---|---|
| HC-01 | clinic | MOH | Boeng Keng Kang Health Centre | `demo-hc01` | HEF + IDPoor + NSSF status + payments | see demo/README.md |
| HC-02 | clinic | MOH | Tuol Kork Health Centre | `demo-hc02` | HEF + IDPoor + NSSF status + payments | see demo/README.md |
| HP-01 | hospital | MOH | Provincial Referral Hospital | `demo-hp01` | HEF + IDPoor + NSSF + payments + health record (summaries, appointments, referrals) | MAO Pisey (0135) |
| SW-01 | social | MOSVY | Social Affairs Office | `demo-sw01` | all 4 programmes, shocks, ID, payments, priority score | see demo/README.md |
| SW-02 | social | MOSVY | Commune Social Worker | `demo-sw02` | all 4 programmes, shocks, ID, payments, priority score | see demo/README.md |
| PL-01 | planning | MOP | Planning Office (IDPoor) | `demo-pl01` | IDPoor + shocks + referrals | see demo/README.md |
| NS-01 | nssf | MLVT | NSSF Branch Office | `demo-ns01` | NSSF status + payments  | see demo/README.md |
| ID-01 | identity | MOI | Civil Registry Office | `demo-id01` | ID documents only | see demo/README.md |
| SC-01 | school | MOEYS | Primary & Secondary School | `demo-sc01` | IDPoor + education records + shocks | MAO Pisey (0135) |
| BZ-01 | business | MOC | Business Support Office | `demo-bz01` | owned businesses (tax, patents) + shocks | MAO Pisey (0135, expired patent) |
| VI-01 | transport | MPWT | Vehicle Inspection Office | `demo-vi01` | vehicles + inspection status | KEO Bunthoeun (0105, poor inspection) |
| CM-01 | commune | MOI | Commune Office | `demo-cm01` | residence + civil records + lost-document reports | PICH Socheata (0079, open lost report) |
| SV-01 | counter | MOI | Service Counter | `demo-sv01` | service applications + whether their evidence is on record + ID documents | MAO Pisey (0135, 5 applications) |
| FL-01 | flood | MOSVY | Flood Response Office | `demo-fl01` | Family Package + flood shocks + active flood alerts/incidents in the area | YIM Bopha (0134, active flood alert) |

The app shows data only: there are no recommendations. The one derived value is the social office's priority score.

The app groups programmes in two: **poor-support** (IDPoor, HEF, Family Package: assessed, no payments) and **social insurance** (NSSF: a membership you pay into, so its payment status sits with it). **Every institution gets the full detail of the records it is approved for**: identifiers and references (record ID, NSSF reference, payment reference, document numbers, dates, basis), so a front desk can log against the right record. What differs between types is which records they receive, not how much detail.
