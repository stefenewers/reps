"""Orders and quotes."""
from fastapi import APIRouter, Depends, Header, Response

from app.api.schemas import CancelIn, OrderIn, QuoteIn, StatusIn
from app.deps import current_tenant
from app.domain import orders, pricing, slots
from app.store import tenants
from app.store.db import get_conn

router = APIRouter(prefix="/v1", tags=["orders"])


@router.post("/quotes")
def quote(body: QuoteIn, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    slot = slots.get(conn, tenant, body.slot_id)
    depot = tenants.depot(conn, tenant["id"], slot["depot_id"])
    return {"slot_id": slot["id"], "date": slot["day"]} | pricing.quote(tenant, depot, slot, body.lat, body.lng, body.bulky_items)


@router.post("/orders", status_code=201)
def create_order(
    body: OrderIn,
    response: Response,
    idempotency_key: str | None = Header(default=None),
    tenant=Depends(current_tenant),
    conn=Depends(get_conn),
):
    """Book a delivery. Send an Idempotency-Key header so a retried request returns the first order (200) instead of
    booking twice."""
    order, created = orders.create(conn, tenant, body.model_dump(), idempotency_key)
    if not created:
        response.status_code = 200
    return order


@router.get("/orders")
def list_orders(date: str | None = None, status: str | None = None, limit: int = 50, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return {"data": orders.search(conn, tenant, date, status, limit)}


@router.get("/orders/{ref}")
def read_order(ref: str, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return orders.get(conn, tenant, ref)


@router.post("/orders/{ref}/cancel")
def cancel_order(ref: str, body: CancelIn | None = None, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    return orders.cancel(conn, tenant, ref, body.reason if body else None)


@router.post("/orders/{ref}/status")
def update_status(ref: str, body: StatusIn, tenant=Depends(current_tenant), conn=Depends(get_conn)):
    """Driver app: out_for_delivery, delivered or failed."""
    return orders.set_status(conn, tenant, ref, body.status, body.note)
