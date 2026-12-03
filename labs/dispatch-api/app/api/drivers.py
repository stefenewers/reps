"""Drivers, the dispatcher's on-shift roster and the driver app's manifest."""
from fastapi import APIRouter, Depends

from app.deps import current_tenant
from app.domain import drivers, routes
from app.store.db import get_conn

router = APIRouter(prefix="/v1/drivers", tags=["drivers"])


@router.get("")
def list_drivers(tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return {"data": drivers.list_for_tenant(conn, tenant)}


@router.get("/on-shift")
def on_shift(date: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    """Who is working that day, with a number to call (the dispatcher console)."""
    return {"date": date, "data": drivers.roster(conn, tenant, date)}


@router.get("/{driver_id}/manifest")
def manifest(driver_id: int, date: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return routes.manifest(conn, tenant, driver_id, date)
