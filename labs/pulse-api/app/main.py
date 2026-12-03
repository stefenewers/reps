"""HTTP layer: routes, API-key auth, request ids and logging, and error -> status code translation."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from app import cache, ratelimit, repository, service, webhooks
from app.db import get_conn
from app.errors import BadRequest, Conflict, NotFound, ProviderError, RateLimited, Unauthorized

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("pulse.http")


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.seed import seed_if_empty  # demo data for the running server (the tests turn this off)

    cache.clear()
    ratelimit.reset()
    logging.getLogger("pulse.config").info("rate limit: %s requests per minute per API key", ratelimit.limit())
    seed_if_empty()
    yield


app = FastAPI(title="Pulse API (Reps lab, synthetic)", lifespan=lifespan)


class UserIn(BaseModel):
    client_user_id: str = Field(min_length=1, max_length=64)
    timezone: str = "UTC"

    @field_validator("client_user_id", "timezone", mode="before")
    @classmethod
    def strip_spaces(cls, value):
        """CSV imports and form fields carry stray spaces: " nw_0001 " is nw_0001. Runs before the length check."""
        return value.strip() if isinstance(value, str) else value


class ConnectIn(BaseModel):
    access_token: str = Field(min_length=1)
    refresh_token: str = Field(min_length=1)


def current_team(x_api_key: str | None = Header(default=None), conn=Depends(get_conn)) -> dict:
    team = repository.team_by_key(conn, x_api_key) if x_api_key else None
    if team is None:
        raise Unauthorized("missing or unknown x-api-key")
    ratelimit.check(x_api_key)
    return team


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
app.add_exception_handler(ProviderError, _error(502))


@app.exception_handler(RateLimited)
async def rate_limited(request: Request, exc: RateLimited):
    return JSONResponse(status_code=429, content={"detail": str(exc)}, headers={"Retry-After": str(exc.retry_after)})


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/v1/users", status_code=201)
def create_user(body: UserIn, team=Depends(current_team), conn=Depends(get_conn)):
    return service.create_user(conn, team, body.client_user_id, body.timezone)


@app.get("/v1/users")
def list_users(limit: int = 50, cursor: str | None = None, team=Depends(current_team), conn=Depends(get_conn)):
    return service.list_users(conn, team, limit, cursor)


@app.get("/v1/users/{user_id}")
def read_user(user_id: int, team=Depends(current_team), conn=Depends(get_conn)):
    return service.get_user(conn, team, user_id)


@app.post("/v1/users/{user_id}/connections/{provider}", status_code=201)
def connect(user_id: int, provider: str, body: ConnectIn, team=Depends(current_team), conn=Depends(get_conn)):
    return service.connect_provider(conn, team, user_id, provider, body.access_token, body.refresh_token)


@app.post("/v1/users/{user_id}/sync")
def sync(user_id: int, provider: str = "fitlink", team=Depends(current_team), conn=Depends(get_conn)):
    return service.sync(conn, team, user_id, provider)


@app.get("/v1/users/{user_id}/activity")
def activity(user_id: int, start: str, end: str, team=Depends(current_team), conn=Depends(get_conn)):
    return {"user_id": user_id, "data": service.daily_activity(conn, team, user_id, start, end)}


@app.get("/v1/webhooks/outbox")
def outbox(team=Depends(current_team)):
    """What customers would have received (the lab has no network)."""
    return {"deliveries": webhooks.OUTBOX[-50:]}
