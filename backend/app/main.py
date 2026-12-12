"""Chhat API: a consent-gated mediator in front of the CamDX sandbox.

Run (dev):   uvicorn app.main:app --app-dir backend --reload
Docs:        /api/docs
"""
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, FastAPI, HTTPException, Path as PathParam
from fastapi.responses import FileResponse, JSONResponse

from . import db, service
from .access import Denied, Session  # noqa: F401  (Denied handled below)
from .camdx import UpstreamError
from .config import settings
from .schemas import (PERSON_PATTERN, AuditOut, ClinicView, ConsentIn, Created, DirectoryPerson,
                      Enrolled, OkOut, Profile, RevokeIn)

PurposeFor = {"self": "screening", "clinic": "care-visit", "assisted": "screening"}
Pid = Annotated[str, PathParam(pattern=PERSON_PATTERN, description="PERSON-NNNN")]


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    yield


app = FastAPI(title="Chhat API", version="0.2", lifespan=lifespan,
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")


@app.exception_handler(Denied)
async def _denied(_, exc: Denied):
    return JSONResponse({"error": "no_consent", "missing": str(exc)}, status_code=403)


@app.exception_handler(UpstreamError)
async def _upstream(_, exc: UpstreamError):
    return JSONResponse({"error": "upstream", "detail": str(exc)}, status_code=502)


api = APIRouter(prefix="/api")


@api.get("/directory", response_model=list[DirectoryPerson], summary="Demo sign-in list (mock CamDigiKey)")
def directory():
    return service.directory()


@api.get("/me/{pid}", response_model=Profile, response_model_exclude_none=True, summary="A citizen's own view")
def me(pid: Pid):
    return service.build_profile(pid, "citizen", "self-view", ["coverage"])


@api.get("/clinic/{pid}", response_model=ClinicView, response_model_exclude_none=True,
         summary="Clinic check: official coverage only")
def clinic(pid: Pid):
    return service.build_profile(pid, "clinic", "care-visit", ["coverage"])


@api.get("/cases", response_model=list[Profile], response_model_exclude_none=True,
         summary="Consenting families, ranked")
def cases():
    return service.cases()


@api.get("/audit/{pid}", response_model=AuditOut, summary="Who accessed this person's data")
def audit(pid: Pid):
    return db.audit_view(pid)


@api.post("/consent", response_model=Created, summary="Grant consent")
def grant(body: ConsentIn):
    days = 1 if body.mode == "clinic" else 90
    return {"id": db.create_consent(body.person_id, body.mode, PurposeFor[body.mode], list(body.fields), days)}


@api.post("/consent/revoke", response_model=OkOut, summary="Withdraw all active consent")
def revoke(body: RevokeIn):
    db.revoke(body.person_id)
    return {"ok": True}


@api.post("/demo/seed", response_model=Enrolled, summary="Demo: assisted enrolment of the sample families")
def seed():
    return {"enrolled": service.seed_demo()}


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
