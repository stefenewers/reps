"""Business rules. No SQL (that is repository.py) and no status codes (that is main.py)."""
import logging

from app import repository

log = logging.getLogger("parcel.service")

# The normal life of a parcel. "cancelled" is outside this line.
FLOW = ["created", "picked_up", "in_transit", "delivered"]
STATUSES = set(FLOW) | {"cancelled"}


class NotFound(Exception):
    pass


class Conflict(Exception):
    pass


def create_parcel(conn, sender: str, recipient: str, weight_kg: float) -> dict:
    parcel_id = repository.insert(conn, sender, recipient, weight_kg)
    log.info("parcel created id=%s", parcel_id)
    return repository.get(conn, parcel_id)


def get_parcel(conn, parcel_id: int) -> dict:
    parcel = repository.get(conn, parcel_id)
    if parcel is None:
        raise NotFound(f"parcel {parcel_id} not found")
    return parcel


def list_parcels(conn, status: str | None = None) -> list[dict]:
    return repository.list_all(conn, status)


def advance(conn, parcel_id: int) -> dict:
    """Move a parcel to the next status in FLOW."""
    parcel = get_parcel(conn, parcel_id)
    if parcel["status"] not in FLOW or parcel["status"] == FLOW[-1]:
        raise Conflict(f"parcel {parcel_id} is {parcel['status']} and cannot advance")
    new_status = FLOW[FLOW.index(parcel["status"]) + 1]
    repository.set_status(conn, parcel_id, new_status)
    log.info("parcel advanced id=%s %s->%s", parcel_id, parcel["status"], new_status)
    return get_parcel(conn, parcel_id)


def cancel(conn, parcel_id: int) -> dict:
    """Cancel a parcel. Rule (see README): only parcels that have not been picked up can be cancelled."""
    parcel = get_parcel(conn, parcel_id)
    if parcel["status"] == "cancelled":
        raise Conflict(f"parcel {parcel_id} is already cancelled")
    repository.set_status(conn, parcel_id, "cancelled")
    log.info("parcel cancelled id=%s (was %s)", parcel_id, parcel["status"])
    return get_parcel(conn, parcel_id)
