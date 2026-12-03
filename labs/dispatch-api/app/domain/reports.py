"""The daily operations summary shown on the tenant's dashboard: orders by depot and status, and booked revenue."""
from collections import Counter

from app.store import orders as order_store
from app.store import tenants
from app.util import money, times


def daily(conn, tenant: dict, day: str) -> dict:
    times.parse_day(day)
    orders = order_store.search(conn, tenant["id"], day, None, 10_000)
    names = {d["id"]: d["name"] for d in tenants.depots(conn, tenant["id"])}
    by_depot: dict[str, Counter] = {}
    for o in orders:
        by_depot.setdefault(names.get(o["depot_id"], "?"), Counter())[o["status"]] += 1
    revenue = sum(o["price_cents"] for o in orders if o["status"] != "cancelled")
    return {
        "date": day,
        "orders": len(orders),
        "by_depot": {depot: dict(sorted(c.items())) for depot, c in sorted(by_depot.items())},
        "booked_revenue_cents": revenue,
        "booked_revenue": money.fmt(revenue),
    }
