"""Customer text messages. Templates are rendered when the notify job runs (not when it is queued), so a message always
describes the order as it is at send time. Messages name the driver by first name only, never their number."""
from app.core.errors import NotFound
from app.domain import drivers
from app.integrations import sms
from app.store import drivers as driver_store
from app.store import orders as order_store
from app.store import tenants
from app.util import times

TEMPLATES = {
    "order_confirmed": "your delivery {ref} is booked for {day}, {start}-{end}. Track it: https://track.example/{code}",
    "out_for_delivery": "{driver} is on the way with {ref}, arriving {start}-{end} today.",
    "delivered": "{ref} was delivered. Thank you!",
    "cancelled": "{ref} for {day} has been cancelled.",
}


def render(template: str, order: dict, driver: dict | None) -> str:
    if template not in TEMPLATES:
        raise ValueError(f"unknown template {template!r}")
    return TEMPLATES[template].format(
        ref=order["ref"], day=times.pretty_day(order["day"]), start=order["start_local"], end=order["end_local"],
        code=order["tracking_code"], driver=drivers.first_name(driver) or "Your driver",
    )


def send_for_order(conn, order_id: int, template: str) -> str:
    """Render and send one message (the notify job). Raises sms.SmsUnavailable when the provider is down."""
    order = order_store.by_id(conn, order_id)
    if order is None:
        raise NotFound(f"order {order_id} not found")
    tenant = tenants.get(conn, order["tenant_id"])
    driver = driver_store.by_id(conn, order["driver_id"]) if order["driver_id"] else None
    return sms.send(conn, tenant, order_id, order["customer_phone"], render(template, order, driver))
