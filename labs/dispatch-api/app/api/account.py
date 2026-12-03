"""The tenant's own account views: notifications sent, the daily report, feature flags, and public tracking."""
from fastapi import APIRouter, Depends

from app.core import flags
from app.core.errors import NotFound
from app.deps import current_tenant
from app.domain import drivers, reports
from app.store import drivers as driver_store
from app.store import notifications
from app.store import orders as order_store
from app.store.db import get_conn

router = APIRouter(tags=["account"])


@router.get("/v1/notifications")
def sent_messages(tenant=Depends(current_tenant), conn=Depends(get_conn)):
    """Text messages sent to this tenant's customers, newest first."""
    return {"data": notifications.for_tenant(conn, tenant["id"])}


@router.get("/v1/reports/daily")
def daily_report(date: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return reports.daily(conn, tenant, date)


@router.get("/v1/flags")
def my_flags(tenant=Depends(current_tenant)):
    return {"flags": flags.snapshot(tenant)}


@router.get("/v1/track/{code}")
def track(code: str, conn=Depends(get_conn)):
    """Public (no key): the customer's tracking page. Status and window only, and the driver's first name."""
    o = order_store.by_tracking(conn, code)
    if o is None:
        raise NotFound("unknown tracking code")
    driver = driver_store.by_id(conn, o["driver_id"]) if o["driver_id"] else None
    return {"ref": o["ref"], "status": o["status"], "date": o["day"], "window": f"{o['start_local']}-{o['end_local']}",
            "driver": drivers.first_name(driver)}
