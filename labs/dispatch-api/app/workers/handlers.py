"""What each job kind does. A handler returns a short description for the log, or raises to be retried."""
from app.domain import notifications, orders, slots


def assign_driver(conn, payload: dict) -> str:
    return orders.assign(conn, payload["order_id"])


def notify(conn, payload: dict) -> str:
    return "sms " + notifications.send_for_order(conn, payload["order_id"], payload["template"])


def expire_holds(conn, payload: dict) -> str:
    return f"released {slots.expire_holds(conn)} holds"


HANDLERS = {
    "assign_driver": assign_driver,
    "notify": notify,
    "expire_holds": expire_holds,
}
