"""Internal operations for the lab (x-admin-key): the job queue, the lab clock and SMS provider incidents."""
from fastapi import APIRouter, Depends

from app.api.schemas import ClockIn, OutageIn
from app.core import clock
from app.deps import require_admin
from app.integrations import sms
from app.store import jobs, notifications
from app.store.db import get_conn
from app.workers import run_once

router = APIRouter(prefix="/v1/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/jobs")
def list_jobs(status: str | None = None, conn=Depends(get_conn)):
    return {"now": clock.now_iso(), "data": jobs.search(conn, status)}


@router.post("/jobs/run")
def run_jobs(conn=Depends(get_conn)):
    """Run every due job once (same as python -m app.workers.run_once)."""
    return run_once.run(conn)


@router.get("/clock")
def read_clock():
    return {"now": clock.now_iso()}


@router.post("/clock")
def move_clock(body: ClockIn, conn=Depends(get_conn)):
    clock.advance(body.advance_minutes)
    clock.save(conn)
    return {"now": clock.now_iso()}


@router.post("/sms/outage")
def sms_outage(body: OutageIn, conn=Depends(get_conn)):
    return {"outage_until": sms.start_outage(conn, body.minutes)}


@router.get("/sms")
def sms_outbox(conn=Depends(get_conn)):
    return {"data": notifications.all_recent(conn)}
