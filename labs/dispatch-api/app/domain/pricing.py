"""Delivery pricing. A quote is a list of lines in integer cents; the total is the sum of the lines, so an invoice
always adds up. Rates are per tenant contract in real life; the lab uses one rate card."""
from app.core import clock, flags
from app.core.config import get_settings
from app.core.errors import BadRequest
from app.integrations import maps
from app.util import geo, money, times

BASE_CENTS = 899
PER_KM_CENTS = 87
BULKY_ITEM_CENTS = 2450
FUEL_RATE = 0.065  # of the distance line
WEEKEND_SURGE_RATE = 0.15  # of base + distance
MAX_KM = 80


def quote(tenant: dict, depot: dict, slot: dict, lat: float, lng: float, bulky_items: int = 0) -> dict:
    if not geo.valid(lat, lng):
        raise BadRequest("lat/lng out of range")
    if bulky_items < 0:
        raise BadRequest("bulky_items cannot be negative")
    km = maps.road_distance_km(depot["lat"], depot["lng"], lat, lng)
    if km > MAX_KM:
        raise BadRequest(f"address is {km} km from the depot; the limit is {MAX_KM} km")
    raw = {"base": BASE_CENTS, "distance": km * PER_KM_CENTS}
    if flags.enabled("fuel_surcharge", tenant):
        raw["fuel_surcharge"] = raw["distance"] * FUEL_RATE
    if bulky_items:
        raw["bulky_items"] = bulky_items * BULKY_ITEM_CENTS
    if times.is_weekend(slot["day"]) and flags.enabled("surge_pricing", tenant):
        raw["weekend_surge"] = (raw["base"] + raw["distance"]) * WEEKEND_SURGE_RATE
    lines = [{"code": code, "amount_cents": money.round_cents(value)} for code, value in raw.items()]
    total = sum(line["amount_cents"] for line in lines)
    return {"currency": "USD", "distance_km": km, "lines": lines, "total_cents": total}


def cancellation_refund(price_cents: int, slot_start_utc) -> tuple[int, str]:
    """Full refund up to DISPATCH_FREE_CANCEL_HOURS before the window starts, half after that."""
    hours_left = (slot_start_utc - clock.now()).total_seconds() / 3600
    if hours_left >= get_settings().free_cancel_hours:
        return price_cents, "full refund"
    return price_cents // 2, "late cancellation: half refund"
