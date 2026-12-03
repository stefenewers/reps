"""HTTP layer: the app, request ids and logging, routers, and error -> status code translation.

Read a request from here: app/api/<resource>.py (route) -> app/domain/<thing>.py (rules) -> app/store/<table>.py (SQL).
Background work goes through app/workers/queue.py.
"""
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api import account, admin, drivers, orders, slots
from app.core import logs
from app.core.errors import BadRequest, Conflict, NotFound, Unauthorized

logs.setup()
log = logs.get("http")


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.core.config import get_settings
    from app.seed import seed  # demo data for the running server (the tests turn this off)

    if get_settings().seed:
        seed()
    yield


app = FastAPI(title="Dispatch API (Reps lab, synthetic)", lifespan=lifespan)


@app.middleware("http")
async def request_id_and_log(request: Request, call_next):
    """Every request gets an id (or keeps the caller's X-Request-ID); one log line per request; the id is echoed back."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:8]
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("rid=%s %s %s -> unhandled error", request_id, request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": "internal error", "request_id": request_id})
    ms = (time.perf_counter() - start) * 1000
    log.info("rid=%s %s %s -> %s (%.1f ms)", request_id, request.method, request.url.path, response.status_code, ms)
    response.headers["X-Request-ID"] = request_id
    return response


def _error(status: int):
    async def handler(request: Request, exc: Exception):
        return JSONResponse(status_code=status, content={"detail": str(exc)})

    return handler


app.add_exception_handler(NotFound, _error(404))
app.add_exception_handler(BadRequest, _error(400))
app.add_exception_handler(Unauthorized, _error(401))
app.add_exception_handler(Conflict, _error(409))

for module in (orders, slots, drivers, account, admin):
    app.include_router(module.router)


@app.get("/health")
def health():
    return {"ok": True}
