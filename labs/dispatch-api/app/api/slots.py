"""Depots, slot availability and holds."""
from fastapi import APIRouter, Depends

from app.deps import current_tenant
from app.domain import slots
from app.store import tenants
from app.store.db import get_conn

router = APIRouter(prefix="/v1", tags=["slots"])


@router.get("/depots")
def list_depots(tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return {"data": [{k: d[k] for k in ("id", "name", "timezone", "lat", "lng")} for d in tenants.depots(conn, tenant["id"])]}


@router.get("/slots")
def availability(depot_id: int, date: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    """Places left in each slot of a depot on a day (cached briefly: checkout pages poll this)."""
    return slots.availability(conn, tenant, depot_id, date)


@router.post("/slots/{slot_id}/holds", status_code=201)
def hold(slot_id: int, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    """Reserve a place while the customer pays. Book it with POST /v1/orders {"hold_token": ...}."""
    return slots.hold(conn, tenant, slot_id)


@router.delete("/holds/{token}", status_code=204)
def release(token: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    slots.release(conn, tenant, token)
