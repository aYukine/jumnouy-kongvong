"""Jomnuy API: citizens see only their own record; institutions only what they scan.

There is no public directory and no lookup by person id. Run (dev): uvicorn app.main:app --app-dir backend --reload
Docs: /api/docs
"""
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse

from . import db, institutions, security, service
from .access import Denied, Session
from .camdx import UpstreamError
from .config import settings
from .institutions import Institution
from .schemas import (CardIn, CardOut, CreateShareIn, InstitutionLoginIn, InstitutionOut, LogOut,
                      OkOut, Profile, ScanIn, ScanOut, ScanStatus, SessionOut, ShareOut)
from .service import AuthError

COOKIE = "jomnuy_session"
SESSION_TTL = 8 * 3600
QR_PREFIX = "jomnuy:"


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    institutions.seed()
    yield


app = FastAPI(title="Jomnuy API", version="0.3", lifespan=lifespan,
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")


@app.exception_handler(AuthError)
async def _auth_error(_, exc: AuthError):
    return JSONResponse({"error": exc.code}, status_code=exc.status)


@app.exception_handler(Denied)
async def _denied(_, exc: Denied):
    return JSONResponse({"error": "not_shared", "missing": str(exc)}, status_code=403)


@app.exception_handler(UpstreamError)
async def _upstream(_, exc: UpstreamError):
    return JSONResponse({"error": "upstream", "detail": str(exc)}, status_code=502)


# ---------------------------------------------------------------- auth helpers
def _client_key(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() or (request.client.host if request.client else "?"))


def _set_session(request: Request, response: Response, role: str, ident: str) -> None:
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(COOKIE, security.sign({"r": role, "id": ident}, SESSION_TTL), max_age=SESSION_TTL,
                        httponly=True, samesite="lax", secure=secure, path="/")


def _auth(request: Request) -> dict | None:
    return security.verify(request.cookies.get(COOKIE))


def citizen_id(request: Request) -> str:
    a = _auth(request)
    if not a or a.get("r") != "citizen":
        raise HTTPException(401, "citizen sign-in required")
    return a["id"]


def institution(request: Request) -> Institution:
    a = _auth(request)
    inst = institutions.get(a["id"]) if a and a.get("r") == "institution" else None
    if not inst:
        raise HTTPException(401, "institution sign-in required")
    return inst


def _inst_out(i: Institution) -> dict:
    return {"id": i.id, "kind": i.kind, "name_en": i.name_en, "name_kh": i.name_kh, "ministry": i.ministry, "area_en": i.area_en, "area_kh": i.area_kh}


api = APIRouter(prefix="/api")


# ---------------------------------------------------------------- auth
@api.get("/institutions", response_model=list[InstitutionOut], summary="Names of institutions (for the sign-in picker)")
def list_institutions():
    return [_inst_out(i) for i in institutions.all_institutions()]


@api.get("/auth/session", response_model=SessionOut, response_model_exclude_none=True)
def session(request: Request):
    a = _auth(request)
    if a and a.get("r") == "citizen":
        p = service.camdx.get(f"/moi/open-api/v1/people/{a['id']}")
        return {"role": "citizen", "person": {"id": a["id"], "name": p.get("full_name"), "name_kh": p.get("full_name_kh")}}
    inst = institutions.get(a["id"]) if a and a.get("r") == "institution" else None
    return {"role": "institution", "institution": _inst_out(inst)} if inst else {}


@api.post("/auth/card", response_model=CardOut, summary="Check a scanned ID card against government records (no login yet)")
def check_card(body: CardIn, request: Request):
    key = "card:" + _client_key(request)
    if security.login_throttle.blocked(key):
        raise AuthError("throttled", 429)
    try:
        person_id, f, verified = service.match_card(body.card)
    except AuthError:
        security.login_throttle.fail(key)
        raise
    return {"name": f["en"], "name_kh": f["kh"], "number": "•" * (len(f["n"]) - 2) + f["n"][-2:], "verified": verified}


@api.post("/auth/citizen", response_model=SessionOut, response_model_exclude_none=True, summary="Citizen sign-in: the ID card alone")
def login_citizen(body: CardIn, request: Request, response: Response):
    key = "login:" + _client_key(request)
    if security.login_throttle.blocked(key):
        raise AuthError("throttled", 429)
    try:
        person = service.login_citizen(body.card)
    except AuthError:
        security.login_throttle.fail(key)
        raise
    security.login_throttle.clear(key)
    _set_session(request, response, "citizen", person["id"])
    return {"role": "citizen", "person": person}


@api.post("/auth/institution", response_model=SessionOut, response_model_exclude_none=True, summary="Institution sign-in")
def login_institution(body: InstitutionLoginIn, request: Request, response: Response):
    key = "inst:" + _client_key(request)
    if security.login_throttle.blocked(key):
        raise AuthError("throttled", 429)
    inst = institutions.authenticate(body.institution_id, body.passcode)
    if not inst:
        security.login_throttle.fail(key)
        raise AuthError("bad_credentials")
    security.login_throttle.clear(key)
    _set_session(request, response, "institution", inst.id)
    return {"role": "institution", "institution": _inst_out(inst)}


@api.post("/auth/logout", response_model=OkOut)
def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


# ---------------------------------------------------------------- citizen (own data only)
@api.get("/me", response_model=Profile, response_model_exclude_none=True, summary="My own record")
def me(pid: str = Depends(citizen_id)):
    return service.build_profile(Session.self_view(pid))


def _who(actor: str):
    i = institutions.get(actor)
    return (i.kind, i.name_en, i.name_kh) if i else (None, actor, actor)


def _share_out(sh: dict) -> dict:
    out = {"id": sh["id"], "items": sh["items"], "created_at": sh["created_at"], "expires_at": sh["expires_at"], "active": sh["active"]}
    if sh["active"]:
        out["code"] = QR_PREFIX + sh["token"]
    if sh["bound_to"]:
        kind, en, kh = _who(sh["bound_to"])
        out["bound_to"] = {"id": sh["bound_to"], "name_en": en, "name_kh": kh, "kind": kind}
    return out


@api.post("/me/shares", response_model=ShareOut, response_model_exclude_none=True, summary="Create a QR for exactly the items I choose")
def create_share(body: CreateShareIn, pid: str = Depends(citizen_id)):
    return _share_out(db.create_share(pid, list(body.items), body.minutes))


@api.get("/me/shares", response_model=list[ShareOut], response_model_exclude_none=True, summary="My QR codes (active first)")
def my_shares(pid: str = Depends(citizen_id)):
    return [_share_out(s) for s in sorted(db.shares_for(pid), key=lambda s: not s["active"])]


@api.post("/me/shares/{sid}/end", response_model=OkOut, summary="End a QR now: its scanner loses access immediately")
def end_share(sid: str, pid: str = Depends(citizen_id)):
    db.end_share(pid, sid)
    return {"ok": True}


@api.post("/me/shares/end-all", response_model=OkOut, summary="End every active QR")
def end_all(pid: str = Depends(citizen_id)):
    db.end_share(pid)
    return {"ok": True}


@api.get("/me/log", response_model=LogOut, response_model_exclude_none=True, summary="Who read my data (by scanning)")
def my_log(pid: str = Depends(citizen_id)):
    entries = []
    for e in db.audit_view(pid):
        if e["actor"] == "citizen":
            continue
        kind, en, kh = _who(e["actor"])
        entries.append({"ts": e["ts"], "institution_id": e["actor"], "kind": kind, "name_en": en, "name_kh": kh,
                        "purpose": e["purpose"], "owners": e["owners"], "decision": e["decision"], "calls": e["calls"]})
    return {"entries": entries}


# ---------------------------------------------------------------- institution: scan
def _valid_share(code: str, inst: Institution) -> dict:
    """The QR must exist, be alive, and belong to this institution (the first one to scan it)."""
    sh = db.share_by_token(code[len(QR_PREFIX):]) if code.startswith(QR_PREFIX) else None
    if not sh or not sh["active"]:
        raise AuthError("qr_invalid", 404)
    if not db.bind_share(sh["id"], inst.id):
        raise AuthError("qr_used", 403)
    return sh


@api.post("/scan", response_model=ScanOut, response_model_exclude_none=True, summary="Scan a citizen's QR")
def scan(body: ScanIn, inst: Institution = Depends(institution)):
    sh = _valid_share(body.code.strip(), inst)
    view = service.shared_view(inst.id, sh)
    return {"institution": _inst_out(inst), "share": {"id": sh["id"], "expires_at": sh["expires_at"], "items": sh["items"]}, **view}


@api.get("/scan/status/{sid}", response_model=ScanStatus, summary="Is the QR I scanned still alive? (the screen wipes itself when not)")
def scan_status(sid: str, inst: Institution = Depends(institution)):
    sh = db.get_share(sid)
    if not sh or sh["bound_to"] != inst.id:
        raise AuthError("qr_invalid", 404)
    return {"active": sh["active"], "expires_at": sh["expires_at"]}


app.include_router(api)


# ---------------------------------------------------------------- built frontend (deploy mode)
DIST: Path = settings.dist_dir
if (DIST / "index.html").is_file():

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404)
        f = (DIST / full_path).resolve()
        if full_path and f.is_file() and DIST.resolve() in f.parents:
            immutable = f.parent.name == "assets"  # hashed by Vite
            return FileResponse(f, headers={"Cache-Control": "public, max-age=31536000, immutable" if immutable else "no-cache"})
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
