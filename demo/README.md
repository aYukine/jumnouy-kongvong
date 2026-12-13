# Demo ID cards (synthetic)

Sample cards for the **Jomnuy** citizen sign-in. Every card is marked SAMPLE / SYNTHETIC and carries a signed QR.
Open one on a second screen (or print it), choose *Scan ID* in the app, and point the camera at it. You can also upload the image.

| Person | Name | ID no. | Expected result | File |
|---|---|---|---|---|
| PERSON-0001 | MAO Socheata | DOC-0001 | ⛔ refused: ID reported lost | `id-cards/0001_MAO-Socheata_lost.png` |
| PERSON-0076 | PICH Bopha | DOC-0192 | ✅ signs in | `id-cards/0076_PICH-Bopha_ok.png` |
| PERSON-0079 | PICH Socheata | DOC-0194 | ✅ signs in | `id-cards/0079_PICH-Socheata_ok.png` |
| PERSON-0081 | LY Samnang | DOC-0195 | ✅ signs in | `id-cards/0081_LY-Samnang_ok.png` |
| PERSON-0083 | PHAN Sophea | DOC-0196 | ⛔ refused: ID expired | `id-cards/0083_PHAN-Sophea_expired.png` |
| PERSON-0095 | PICH Narith | DOC-0202 | ✅ signs in | `id-cards/0095_PICH-Narith_ok.png` |
| PERSON-0097 | MAO Vanna | DOC-0203 | ⛔ refused: ID expired | `id-cards/0097_MAO-Vanna_expired.png` |
| PERSON-0105 | KEO Bunthoeun | DOC-0207 | ✅ signs in | `id-cards/0105_KEO-Bunthoeun_ok.png` |
| PERSON-0107 | LY Piseth | DOC-0208 | ✅ signs in | `id-cards/0107_LY-Piseth_ok.png` |
| PERSON-0109 | YIM Bunthoeun | DOC-0209 | ✅ signs in | `id-cards/0109_YIM-Bunthoeun_ok.png` |
| PERSON-0111 | LY Narith | DOC-0210 | ⛔ refused: ID expired | `id-cards/0111_LY-Narith_expired.png` |
| PERSON-0116 | PICH Sreyneang | DOC-0213 | ⛔ refused: ID reported lost | `id-cards/0116_PICH-Sreyneang_lost.png` |
| PERSON-0117 | TEP Visal | DOC-0214 | ✅ signs in | `id-cards/0117_TEP-Visal_ok.png` |
| PERSON-0119 | MEAS Dalin | DOC-0216 | ✅ signs in | `id-cards/0119_MEAS-Dalin_ok.png` |
| PERSON-0120 | PICH Leakhena | DOC-0217 | ✅ signs in | `id-cards/0120_PICH-Leakhena_ok.png` |
| PERSON-0125 | TEP Piseth | DOC-0222 | ✅ signs in | `id-cards/0125_TEP-Piseth_ok.png` |
| PERSON-0128 | SOK Leakhena | DOC-0225 | ✅ signs in | `id-cards/0128_SOK-Leakhena_ok.png` |
| PERSON-0130 | PICH Kosal | DOC-0227 | ✅ signs in | `id-cards/0130_PICH-Kosal_ok.png` |
| PERSON-0132 | OUK Ratanak | DOC-0229 | ✅ signs in | `id-cards/0132_OUK-Ratanak_ok.png` |
| PERSON-0134 | YIM Bopha | DOC-0231 | ✅ signs in | `id-cards/0134_YIM-Bopha_ok.png` |
| PERSON-0135 | MAO Pisey | DOC-0232 | ✅ signs in | `id-cards/0135_MAO-Pisey_ok.png` |
| PERSON-0136 | PHAN Socheata | DOC-0233 | ✅ signs in | `id-cards/0136_PHAN-Socheata_ok.png` |
| PERSON-0137 | NOU Bunthoeun | DOC-0234 | ✅ signs in | `id-cards/0137_NOU-Bunthoeun_ok.png` |
| PERSON-0138 | OUK Sreymom | DOC-0235 | ✅ signs in | `id-cards/0138_OUK-Sreymom_ok.png` |
| PERSON-0139 | KEO Pisey | DOC-0236 | ✅ signs in | `id-cards/0139_KEO-Pisey_ok.png` |
| — | PICH Bopha (DOB edited) | DOC-0192 | ⛔ refused: signature invalid | `id-cards/X1_tampered_rejected.png` |
| — | PICH Bopha (DOB differs from MOI) | DOC-0192 | ⛔ refused: data ≠ government record | `id-cards/X2_mismatch_rejected.png` |

Sign in with the card and a 6-digit PIN. The first sign-in runs a simulated face check, then asks you to choose the PIN.
The face on each card is a drawn mock-up, the same one institutions see after approval.
To show the first sign-in again: `docker compose exec -w /app/backend jomnuy python -m app.reset_pin`.
