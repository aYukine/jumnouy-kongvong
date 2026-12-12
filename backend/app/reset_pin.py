"""Demo helper: forget every citizen PIN, so the first-time sign-in (face check + new PIN) can be shown again.
Usage: CHHAT_DB=... python -m app.reset_pin     (in Docker: docker compose exec -w /app/backend jomnuy python -m app.reset_pin)"""
from . import db

with db.tx() as c:
    print(f"forgot {c.execute('DELETE FROM pins').rowcount} PIN(s)")
