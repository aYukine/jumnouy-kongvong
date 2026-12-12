#!/usr/bin/env python3
"""Feasibility check: is the CamDX sandbox data enough for the shock-response idea?

Reads CAMDX_TOKEN from ../.env (never printed). Stdlib only.
Run: python3 scripts/feasibility.py
"""
import json
import subprocess
import sys
import urllib.parse
from collections import Counter, defaultdict
from pathlib import Path

BASE = "https://sbh-api.tsc.gov.kh"
ENV = Path(__file__).resolve().parent.parent / ".env"


def load_token():
    for line in ENV.read_text().splitlines():
        line = line.strip()
        if line.startswith("CAMDX_TOKEN"):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("CAMDX_TOKEN not found in .env")


TOKEN = load_token()
CALLS = 0


def get(path, **params):
    """GET via the real curl binary (token passed on stdin, not argv)."""
    global CALLS
    qs = urllib.parse.urlencode(params, safe="[],:")
    url = f"{BASE}{path}" + (f"?{qs}" if qs else "")
    cfg = f'header = "Authorization: Bearer {TOKEN}"\nurl = "{url}"\n'
    CALLS += 1
    p = subprocess.run(
        ["curl", "-sS", "-g", "-K", "-", "-w", "\n%{http_code}"],
        input=cfg, capture_output=True, text=True, timeout=30,
    )
    if p.returncode != 0:
        return 0, p.stderr.strip()
    body, _, code = p.stdout.rpartition("\n")
    code = int(code)
    if code == 200:
        return code, json.loads(body)
    return code, body.strip()[:200]


def fetch_all(path, **filters):
    items, offset = [], 0
    while True:
        st, page = get(path, limit=100, offset=offset, **filters)
        if st != 200:
            print(f"  ! {path} -> {st} {page}")
            return None
        items += page["items"]
        offset += 100
        if offset >= page["total"]:
            return items


def hdr(t):
    print(f"\n=== {t} ===")


# ---------------------------------------------------------------- 1. access
hdr("1. Token access (one LIST call per owner/resource)")
probes = {
    "moi": ["people", "households", "identity-documents", "lost-reports", "identity-verifications"],
    "moh": ["coverages", "clinical-summaries", "referrals", "appointments", "event-notifications"],
    "mop": ["coverages", "geo-areas"],
    "mlvt": ["coverages", "payment-statuses"],
    "mosvy": ["coverages", "shock-events", "social-referrals", "event-notifications"],
    "mpwt": ["incidents", "public-alerts", "roads"],
}
for owner, res in probes.items():
    for r in res:
        st, body = get(f"/{owner}/open-api/v1/{r}", limit=1)
        total = body.get("total") if st == 200 else body
        print(f"  {owner:6}{r:24}{st}  total={total}")

# ---------------------------------------------------------------- 2. load
hdr("2. Loading data")
D = {}
for key, owner, res in [
    ("people", "moi", "people"),
    ("households", "moi", "households"),
    ("idocs", "moi", "identity-documents"),
    ("lost", "moi", "lost-reports"),
    ("idver", "moi", "identity-verifications"),
    ("shocks", "mosvy", "shock-events"),
    ("referrals", "mosvy", "social-referrals"),
    ("pay", "mlvt", "payment-statuses"),
    ("incidents", "mpwt", "incidents"),
    ("alerts", "mpwt", "public-alerts"),
    ("areas", "mop", "geo-areas"),
    ("clin", "moh", "clinical-summaries"),
]:
    D[key] = fetch_all(f"/{owner}/open-api/v1/{res}") or []
    print(f"  {key:10}{len(D[key])}")

COV = {}
for owner in ["mop", "moh", "mlvt", "mosvy"]:
    COV[owner] = fetch_all(f"/{owner}/open-api/v1/coverages") or []
    print(f"  cov/{owner:6}{len(COV[owner])}")

# ---------------------------------------------------------------- 3. coverage
hdr("3. Coverage: programme x owner x status")
cnt = Counter()
for owner, rows in COV.items():
    for c in rows:
        cnt[(c["programme_code"], owner, c["status"])] += 1
for (p, o, s), n in sorted(cnt.items()):
    print(f"  {p:15}{o:7}{s:14}{n}")
print("  programme -> owners:")
po = defaultdict(set)
for owner, rows in COV.items():
    for c in rows:
        po[c["programme_code"]].add(owner)
for p, os_ in po.items():
    print(f"    {p}: {sorted(os_)}")

# ---------------------------------------------------------------- 4. join
hdr("4. Shock households vs coverage")
person_hh = defaultdict(set)
for h in D["households"]:
    for m in h["member_ids"]:
        person_hh[m].add(h["household_id"])

# coverage index by person and household (all owners)
cov_by_person, cov_by_hh = defaultdict(list), defaultdict(list)
for owner, rows in COV.items():
    for c in rows:
        c = {**c, "_owner": owner}
        if c.get("person_id"):
            cov_by_person[c["person_id"]].append(c)
        if c.get("household_id"):
            cov_by_hh[c["household_id"]].append(c)

print(f"  shock events: {len(D['shocks'])}  types: {dict(Counter(s['event_type'] for s in D['shocks']))}")
no_hh = [s for s in D["shocks"] if not s.get("household_id") and not person_hh.get(s["person_id"])]
print(f"  shocks with no resolvable household: {len(no_hh)}")

TODAY = "2026-12-02"
rows = []
for s in D["shocks"]:
    hhs = set(person_hh.get(s["person_id"], []))
    if s.get("household_id"):
        hhs.add(s["household_id"])
    covs = list(cov_by_person.get(s["person_id"], []))
    for h in hhs:
        covs += cov_by_hh.get(h, [])
    seen, uniq = set(), []
    for c in covs:
        if c["id"] not in seen:
            seen.add(c["id"])
            uniq.append(c)
    active = [c for c in uniq if c["status"] == "ELIGIBLE" and (not c.get("valid_until") or c["valid_until"] >= TODAY)]
    progs = {c["programme_code"] for c in active}
    rows.append((s, hhs, uniq, progs))

none = sum(1 for *_, progs in rows if not progs)
print(f"  shocks with NO active eligible coverage (protection gap): {none}/{len(rows)}")
print("  gap by number of the 4 programmes held:", dict(Counter(len(p) for *_, p in rows)))
missing = Counter()
for *_, progs in rows:
    for p in ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"]:
        if p not in progs:
            missing[p] += 1
print("  missing programme counts among shocked people:", dict(missing))

# referral coverage
ref_hh = {r["household_id"] for r in D["referrals"]}
shock_hh = set().union(*(hhs for _, hhs, *_ in rows)) if rows else set()
print(f"  shock households: {len(shock_hh)}; already with a social referral: {len(shock_hh & ref_hh)}")
print("  referral status:", dict(Counter(r["status"] for r in D["referrals"])),
      " priority:", dict(Counter(r["priority"] for r in D["referrals"])))

# ---------------------------------------------------------------- 5. signals
hdr("5. Extra signals for the shocked")
shock_people = {s["person_id"] for s in D["shocks"]}
bad_docs = [d for d in D["idocs"] if d["person_id"] in shock_people and d["status"] != "VALID"]
print(f"  shocked people with non-VALID id doc: {len({d['person_id'] for d in bad_docs})}  {dict(Counter(d['status'] for d in bad_docs))}")
lost = [l for l in D["lost"] if l["person_id"] in shock_people]
print(f"  shocked people with lost reports: {len({l['person_id'] for l in lost})}")
unver = [p for p in D["people"] if p["id"] in shock_people and p["identity_status"] != "VERIFIED"]
print(f"  shocked people not VERIFIED: {len(unver)}  {dict(Counter(p['identity_status'] for p in unver))}")
weak = [v for v in D["idver"] if v["person_id"] in shock_people and v["incorrect_fields"]]
print(f"  shocked people with identity-check mismatches: {len({v['person_id'] for v in weak})}")
failed = [p for p in D["pay"] if p["status"] in ("FAILED", "PENDING") and p["person_id"] in shock_people]
print(f"  shocked people with FAILED/PENDING NSSF payment: {len({p['person_id'] for p in failed})}")
clin = {c["person_id"] for c in D["clin"] if c["person_id"] in shock_people}
print(f"  shocked people with clinical summary: {len(clin)}")

# flood correlation
flood_areas = {i["area_id"] for i in D["incidents"] if i["incident_type"] == "FLOOD"} | \
              {a["area_id"] for a in D["alerts"] if a["alert_type"] == "FLOOD"}
flood_shocks = [s for s in D["shocks"] if s["event_type"] == "FLOOD"]
hit = [s for s in flood_shocks if s["area_id"] in flood_areas]
print(f"  FLOOD shocks: {len(flood_shocks)}; in an area with FLOOD incident/alert: {len(hit)}")
print(f"  areas with flood incident/alert: {len(flood_areas)}")

# ---------------------------------------------------------------- 6. sample
hdr("6. Sample ranked output (top 5 by gap size)")
areas = {a["id"]: a for a in D["areas"]}
people = {p["id"]: p for p in D["people"]}
ranked = sorted(rows, key=lambda r: (len(r[3]), r[0]["occurred_on"]))
for s, hhs, covs, progs in ranked[:5]:
    p = people.get(s["person_id"], {})
    a = areas.get(s["area_id"], {})
    print(f"  {s['id']} {s['event_type']:9} {s['occurred_on']} {p.get('full_name', '?')} "
          f"@ {a.get('name_en', s['area_id'])}  hh={sorted(hhs)}  active={sorted(progs) or '-'}")

hdr("Done")
print(f"  API calls made: {CALLS}")
