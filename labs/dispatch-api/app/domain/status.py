"""The order status machine. Every status change goes through require(), so the rules live in one table.

    scheduled ──> assigned ──> out_for_delivery ──> delivered
        │  ^          │                 │
        │  └──────────┤ (unassign)      └──> failed ──> cancelled
        └──> cancelled <┘

Once the van has left (out_for_delivery) the order can only end as delivered or failed: the goods are on the road.
"""
from app.core.errors import BadRequest, Conflict

ALLOWED: dict[str, set[str]] = {
    "scheduled": {"assigned", "cancelled"},
    "assigned": {"scheduled", "out_for_delivery", "cancelled"},
    "out_for_delivery": {"delivered", "failed"},
    "failed": {"cancelled"},
    "delivered": set(),
    "cancelled": set(),
}
STATUSES = set(ALLOWED)
FINAL = {s for s, nxt in ALLOWED.items() if not nxt}
# What the driver app may set through POST /v1/orders/{ref}/status (assignment and cancellation have their own routes).
DRIVER_SETTABLE = {"out_for_delivery", "delivered", "failed"}


def require(current: str, new: str) -> None:
    if new not in STATUSES:
        raise BadRequest(f"unknown status {new!r}")
    if new not in ALLOWED[current]:
        raise Conflict(f"cannot move an order from {current} to {new}")


def can(current: str, new: str) -> bool:
    return new in ALLOWED.get(current, set())
