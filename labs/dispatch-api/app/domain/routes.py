"""A driver's manifest for a day: stops grouped by slot window, ordered nearest-neighbour from the depot within each
window, with an estimated arrival. Used by the driver app; nothing else depends on it."""
from datetime import timedelta

from app.domain import drivers
from app.integrations import maps
from app.store import orders as order_store
from app.store import tenants
from app.util import times

SERVICE_MINUTES = 6  # parking, stairs, signature


def _nearest_first(start: tuple[float, float], stops: list[dict]) -> list[dict]:
    here, left, out = start, list(stops), []
    while left:
        nxt = min(left, key=lambda s: (maps.road_distance_km(*here, s["lat"], s["lng"]), s["id"]))
        out.append(nxt)
        left.remove(nxt)
        here = (nxt["lat"], nxt["lng"])
    return out


def manifest(conn, tenant: dict, driver_id: int, day: str) -> dict:
    times.parse_day(day)
    driver = drivers.get(conn, tenant, driver_id)
    depot = tenants.depot(conn, tenant["id"], driver["depot_id"])
    live = [o for o in order_store.stops_for_driver(conn, driver_id, day) if o["status"] != "cancelled"]
    windows: dict[tuple[str, str], list[dict]] = {}
    for o in live:
        windows.setdefault((o["start_local"], o["end_local"]), []).append(o)
    stops, here = [], (depot["lat"], depot["lng"])
    for (start, end), group in sorted(windows.items()):
        clock_at = times.local_to_utc(day, start, depot["timezone"])
        for o in _nearest_first(here, group):
            km = maps.road_distance_km(*here, o["lat"], o["lng"])
            clock_at += timedelta(minutes=maps.drive_minutes(km))
            stops.append({"ref": o["ref"], "status": o["status"], "address": o["address"], "window": f"{start}-{end}",
                          "eta": times.local_hhmm(clock_at, depot["timezone"]), "km_from_previous": km})
            clock_at += timedelta(minutes=SERVICE_MINUTES)
            here = (o["lat"], o["lng"])
    return {"driver_id": driver_id, "date": day, "depot": depot["name"], "stops": stops}
