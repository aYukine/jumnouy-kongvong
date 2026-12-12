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
from .schemas import (ApproveIn, CardIn, CardOut, CitizenIn, InstitutionLoginIn, InstitutionOut, LogOut,
                      MoreOut, OkOut, Profile, QrOut, RequestsOut, ScanIn, ScanOut, ScanRequestOut, ScanStatus, SessionOut)
from .service import AuthError

COOKIE = "jomnuy_session"
SESSION_TTL = 8 * 3600
QR_PREFIX = "jomnuy:"


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    institutions.seed()
    yield


app = FastAPI(title="JUMNOUY API", version="0.3", lifespan=lifespan,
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
    return {"name": f["en"], "name_kh": f["kh"], "number": "•" * (len(f["n"]) - 2) + f["n"][-2:], "verified": verified, "has_pin": db.has_pin(person_id),
            "photo": service.mock_face(person_id, f["g"])}


@api.post("/auth/citizen", response_model=SessionOut, response_model_exclude_none=True, summary="Citizen sign-in: ID card + PIN (first time: face check, then a new PIN)")
def login_citizen(body: CitizenIn, request: Request, response: Response):
    key = "login:" + _client_key(request)
    if security.login_throttle.blocked(key):
        raise AuthError("throttled", 429)
    try:
        person = service.login_citizen(body.card, body.pin, body.face)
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
    inst = institutions.authenticate(body.institution_id.strip().upper(), body.passcode)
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


@api.get("/me/more", response_model=MoreOut, response_model_exclude_none=True, summary="My own applications, health record, residence, civil records, ... (loaded after /me)")
def me_more(pid: str = Depends(citizen_id)):
    return service.self_extras(pid)


@api.get("/me/qr", response_model=QrOut, summary="My short-lived QR code (the app asks for a new one every ~25 s)")
def my_qr(pid: str = Depends(citizen_id)):
    return {"code": QR_PREFIX + db.issue_qr(pid), "ttl": db.QR_TTL}


@api.post("/me/revoke", response_model=OkOut, summary="End every open visit now (and kill my QR codes)")
def revoke(pid: str = Depends(citizen_id)):
    db.end_grants(pid)
    return {"ok": True}


@api.get("/me/log", response_model=LogOut, response_model_exclude_none=True, summary="Who scanned me, and which visits are open")
def my_log(pid: str = Depends(citizen_id)):
    entries = []
    for e in db.audit_view(pid):
        if e["actor"] == "citizen":
            continue
        kind, en, kh = _who(e["actor"])
        entries.append({"ts": e["ts"], "institution_id": e["actor"], "kind": kind, "name_en": en, "name_kh": kh,
                        "purpose": e["purpose"], "owners": e["owners"], "decision": e["decision"], "calls": e["calls"]})
    grants = []
    for g in db.grants_for(pid):
        kind, en, kh = _who(g["grantee"])
        if g["status"] == "denied":                     # refused or unanswered: nothing was read, but they did ask
            entries.append({"ts": g["created_at"], "institution_id": g["grantee"], "kind": kind, "name_en": en, "name_kh": kh,
                            "purpose": "shared-qr", "owners": [], "decision": "DENIED", "calls": 0})
        if g["status"] in ("pending", "denied"):
            continue
        grants.append({"id": g["id"], "institution_id": g["grantee"], "kind": kind, "name_en": en, "name_kh": kh,
                       "created_at": g["created_at"], "expires_at": g["expires_at"], "active": g["active"]})
    entries.sort(key=lambda e: e["ts"], reverse=True)
    return {"entries": entries, "grants": grants}


@api.get("/me/requests", response_model=RequestsOut, summary="Institutions waiting for my approval")
def my_requests(pid: str = Depends(citizen_id)):
    out = []
    for g in db.grants_for(pid):
        i = institutions.get(g["grantee"])
        if g["status"] == "pending" and i:
            out.append({"id": g["id"], "institution": _inst_out(i), "items": service.requested_items(i), "expires_at": g["expires_at"]})
    return {"requests": out}


@api.post("/me/requests/{gid}", response_model=OkOut, summary="Approve or refuse an institution's request to see my data")
def answer_request(gid: str, body: ApproveIn, pid: str = Depends(citizen_id)):
    if body.approve:
        service.require_pin(pid, body.pin)              # a phone left signed in cannot approve on its own
    if not db.decide_grant(gid, pid, body.approve):
        raise AuthError("request_gone", 409)
    return {"ok": True}


# ---------------------------------------------------------------- institution: scan
@api.post("/scan", response_model=ScanRequestOut, summary="Scan a citizen's QR: asks for their approval, returns no data")
def scan(body: ScanIn, inst: Institution = Depends(institution)):
    code = body.code.strip()
    token = code[len(QR_PREFIX):] if code.startswith(QR_PREFIX) else ""
    person_id = db.resolve_qr(token) if token else None
    if not person_id:
        raise AuthError("qr_invalid", 404)
    if not db.bind_qr(token, inst.id):                  # the first scanner owns this code
        raise AuthError("qr_used", 403)
    g = db.open_grant(person_id, inst.id)
    return {"institution": _inst_out(inst), "share": {"id": g["id"], "status": g["status"], "expires_at": g["expires_at"]}}


def _own_visit(gid: str, inst: Institution) -> dict:
    g = db.get_grant(gid)
    if not g or g["grantee"] != inst.id:
        raise AuthError("qr_invalid", 404)
    return g


@api.get("/scan/status/{gid}", response_model=ScanStatus, summary="Has the citizen answered, and is the visit still open?")
def scan_status(gid: str, inst: Institution = Depends(institution)):
    g = _own_visit(gid, inst)
    return {"status": g["status"], "active": g["active"], "expires_at": g["expires_at"]}


@api.get("/scan/result/{gid}", response_model=ScanOut, response_model_exclude_none=True,
         summary="The data this institution type may see, only after the citizen approved")
def scan_result(gid: str, inst: Institution = Depends(institution)):
    g = _own_visit(gid, inst)
    if not g["active"]:
        return JSONResponse({"error": "not_approved", "message": "User didn't approve data viewing"}, status_code=403)
    view = service.shared_view(inst, g["person_id"], g)
    items = view.pop("items")
    return {"institution": _inst_out(inst), "share": {"id": g["id"], "expires_at": g["expires_at"], "items": items}, **view}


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
