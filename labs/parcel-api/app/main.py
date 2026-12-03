"""HTTP layer: routes, request ids and logging, and exception -> status code translation."""
import logging
import time
import uuid
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

from app import service
from app.db import get_conn

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("parcel.http")

STATIC = Path(__file__).resolve().parent / "static"

app = FastAPI(title="Parcel API (Reps lab)")


class ParcelIn(BaseModel):
    sender: str = Field(min_length=1, max_length=80)
    recipient: str = Field(min_length=1, max_length=80)
    weight_kg: float = Field(gt=0, le=30)


@app.middleware("http")
async def request_id_and_log(request: Request, call_next):
    """Give every request an id (or keep the caller's X-Request-ID), log one line per request, echo the id back."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:8]
    request.state.request_id = request_id
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        # An unexpected error: full traceback in the server log, only the request id to the caller.
        log.exception("rid=%s %s %s -> unhandled error", request_id, request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": "internal error", "request_id": request_id})
    ms = (time.perf_counter() - start) * 1000
    log.info("rid=%s %s %s -> %s (%.1f ms)", request_id, request.method, request.url.path, response.status_code, ms)
    response.headers["X-Request-ID"] = request_id
    return response


@app.exception_handler(service.NotFound)
async def not_found(request: Request, exc: service.NotFound):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(service.Conflict)
async def conflict(request: Request, exc: service.Conflict):
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/parcels", status_code=201)
def create_parcel(body: ParcelIn, conn=Depends(get_conn)):
    return service.create_parcel(conn, body.sender, body.recipient, body.weight_kg)


@app.get("/parcels")
def list_parcels(status: str | None = None, conn=Depends(get_conn)):
    return service.list_parcels(conn, status)


@app.get("/parcels/{parcel_id}")
def read_parcel(parcel_id: int, conn=Depends(get_conn)):
    return service.get_parcel(conn, parcel_id)


@app.post("/parcels/{parcel_id}/advance")
def advance_parcel(parcel_id: int, conn=Depends(get_conn)):
    return service.advance(conn, parcel_id)


@app.post("/parcels/{parcel_id}/cancel")
def cancel_parcel(parcel_id: int, conn=Depends(get_conn)):
    return service.cancel(conn, parcel_id)
