#!/usr/bin/env python3
"""Make SYNTHETIC demo national-ID card images for the sample people (demo only).

Each card carries a signed QR (see backend/app/card.py) that the app's "scan ID" login decodes and
checks against the government records. Cards are clearly marked SAMPLE / SYNTHETIC and use no real emblem.

Usage:  .venv/bin/python scripts/make_id_cards.py        ->  demo/id-cards/*.png + demo/README.md
"""
import base64
import html
import io
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import qrcode

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from app import camdx, card, face  # noqa: E402

OUT = ROOT / "demo" / "id-cards"
WORK = ROOT / ".run" / "cards"
W, H = 856, 540

TEMPLATE = """<!doctype html><meta charset="utf-8"><style>
*{{box-sizing:border-box}} body{{margin:0;width:{W}px;height:{H}px;font-family:"Noto Sans Khmer","Khmer OS Siemreap",system-ui,sans-serif;color:#10243b}}
.card{{position:relative;width:{W}px;height:{H}px;overflow:hidden;background:linear-gradient(135deg,#eaf3fd 0%,#fdf3dc 100%);border:6px solid #7fb2ec;border-radius:34px}}
.mark{{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}}
.mark span{{transform:rotate(-24deg);font:800 54px/1 system-ui;letter-spacing:6px;color:rgba(16,36,59,.07);white-space:nowrap}}
.top{{display:flex;justify-content:space-between;align-items:center;padding:20px 30px 0}}
.top b{{font-size:21px}} .top small{{font:700 13px system-ui;background:#e8a317;color:#fff;border-radius:999px;padding:5px 12px;letter-spacing:.5px}}
.body{{display:flex;gap:26px;padding:14px 30px}}
.photo{{width:176px;height:224px;border-radius:18px;background:#cfe1f7;display:grid;place-items:center;flex:none}}
.info{{flex:1;min-width:0}} .kh{{font-size:37px;font-weight:700;line-height:1.5}} .en{{font:700 27px/1.3 system-ui;margin-bottom:12px}}
.grid{{display:grid;grid-template-columns:auto 1fr;gap:5px 16px;font:500 18px/1.4 system-ui}} .grid i{{font-style:normal;color:#5b6b7e}}
.num{{font-weight:800;letter-spacing:1.5px}}
.qr{{position:absolute;right:26px;bottom:24px;background:#fff;padding:7px;border-radius:12px}} .qr img{{display:block;width:150px;height:150px}}
.foot{{position:absolute;left:30px;bottom:22px;font:600 13px system-ui;color:#5b6b7e;max-width:560px}}
</style><div class="card"><div class="mark"><span>SAMPLE · SYNTHETIC</span></div>
<div class="top"><b>ប័ណ្ណអត្តសញ្ញាណគំរូ · SAMPLE ID CARD</b><small>DEMO ONLY</small></div>
<div class="body"><div class="photo"><img src="{face}" width="176" height="212" style="border-radius:14px"></div>
<div class="info"><div class="kh">{kh}</div><div class="en">{en}</div>
<div class="grid"><i>ID No.</i><span class="num">{n}</span><i>DOB</i><span>{dob}</span><i>Sex</i><span>{g}</span><i>Issued</i><span>{iss}</span><i>Expires</i><span>{exp}</span></div></div></div>
<div class="qr"><img src="data:image/png;base64,{qr}"></div>
<div class="foot">Synthetic data for the CamDX Hackathon demo. Not a real identity document.</div></div>"""


def qr_b64(text: str) -> str:
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=1)
    q.add_data(text); q.make(fit=True)
    buf = io.BytesIO(); q.make_image(fill_color="black", back_color="white").save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def render(name: str, fields: dict, shown: dict, payload: str, pid: str) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    page = WORK / f"{name}.html"
    page.write_text(TEMPLATE.format(W=W, H=H, qr=qr_b64(payload), face=face.data_uri(pid, fields["g"]), **{k: html.escape(str(v)) for k, v in shown.items()}))
    subprocess.run(["chromium", "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", f"--window-size={W},{H}",
                    f"--screenshot={OUT / (name + '.png')}", f"file://{page}"], capture_output=True, timeout=60)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    shocks = camdx.list_all("/mosvy/open-api/v1/shock-events")
    ids = sorted({s["person_id"] for s in shocks})
    docs = {d["person_id"]: d for d in camdx.list_every("/moi/open-api/v1/identity-documents", document_type="NATIONAL_ID")}
    people = {p["id"]: p for p in camdx.list_every("/moi/open-api/v1/people")}
    jobs, rows = [], []
    for pid in ids:
        p, d = people[pid], docs[pid]
        f = {"n": d["document_ref"], "en": p["full_name"], "kh": p["full_name_kh"], "dob": p["dob"], "g": p["gender"], "iss": d["issued_date"]}
        exp = d.get("expired_date") or "—"
        expired = d["status"] == "EXPIRED" or (d.get("expired_date") and d["expired_date"] < date.today().isoformat())
        outcome = "lost" if d["status"] == "LOST" else "expired" if expired else "ok"
        slug = re.sub(r"[^A-Za-z0-9]+", "-", p["full_name"]).strip("-")
        name = f"{pid[-4:]}_{slug}_{outcome}"
        shown = {**f, "exp": exp}
        jobs.append((name, f, shown, card.encode(f), pid))
        rows.append((pid, p["full_name"], d["document_ref"], outcome, name))

    # two deliberate bad cards, built from the first valid person
    base = next(r for r in rows if r[3] == "ok"); p0, d0 = people[base[0]], docs[base[0]]
    f0 = {"n": d0["document_ref"], "en": p0["full_name"], "kh": p0["full_name_kh"], "dob": p0["dob"], "g": p0["gender"], "iss": d0["issued_date"]}
    fake = dict(f0, dob="1999-09-09")
    good_code = card.encode(f0)
    tampered_code = card.encode(fake).rsplit(".", 1)[0] + "." + good_code.rsplit(".", 1)[1]   # edited data, old signature
    jobs.append(("X1_tampered_rejected", fake, {**fake, "exp": "—"}, tampered_code, base[0]))
    jobs.append(("X2_mismatch_rejected", fake, {**fake, "exp": "—"}, card.encode(fake), base[0]))          # signed, but disagrees with MOI
    rows.append(("—", p0["full_name"] + " (DOB edited)", d0["document_ref"], "tampered", "X1_tampered_rejected"))
    rows.append(("—", p0["full_name"] + " (DOB differs from MOI)", d0["document_ref"], "mismatch", "X2_mismatch_rejected"))

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: render(*j), jobs))

    md = ["# Demo ID cards (synthetic)", "",
          "Sample cards for the **JUMNOUY** citizen sign-in. Every card is marked SAMPLE / SYNTHETIC and carries a signed QR.",
          "Open one on a second screen (or print it), choose *Scan ID* in the app, and point the camera at it. You can also upload the image.", "",
          "| Person | Name | ID no. | Expected result | File |", "|---|---|---|---|---|"]
    meaning = {"ok": "✅ signs in", "expired": "⛔ refused: ID expired", "lost": "⛔ refused: ID reported lost",
               "tampered": "⛔ refused: signature invalid", "mismatch": "⛔ refused: data ≠ government record"}
    md += [f"| {a} | {b} | {c} | {meaning[d]} | `id-cards/{e}.png` |" for a, b, c, d, e in rows]
    md += ["", "Sign in with the card and a 6-digit PIN. The first sign-in runs a simulated face check, then asks you to choose the PIN.",
           "The face on each card is a drawn mock-up, the same one institutions see after approval.",
           "To show the first sign-in again: `docker compose exec -w /app/backend jomnuy python -m app.reset_pin`.", ""]
    (ROOT / "demo" / "README.md").write_text("\n".join(md))
    made = sorted(OUT.glob("*.png"))
    print(f"{len(made)} card images in {OUT}")


if __name__ == "__main__":
    main()
