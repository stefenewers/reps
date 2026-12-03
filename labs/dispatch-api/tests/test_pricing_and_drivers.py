"""Existing behavior: quotes, the driver roster and the manifest."""
from conftest import FERNWAY, FRI, HARBOR, OAKLINE, SAT


def quote(client, slot, headers=FERNWAY, lat=41.86, lng=-87.66, **extra):
    r = client.post("/v1/quotes", json={"slot_id": slot, "lat": lat, "lng": lng} | extra, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_weekday_quote(client, world):
    q = quote(client, world.slot(day=FRI))
    assert [line["code"] for line in q["lines"]] == ["base", "distance", "fuel_surcharge"]
    assert q["currency"] == "USD" and 0 < q["distance_km"] < 5


def test_weekend_surge_applies_by_default(client, world):
    q = quote(client, world.slot(day=SAT))
    assert "weekend_surge" in [line["code"] for line in q["lines"]]


def test_bulky_items_and_distance_limit(client, world):
    slot = world.slot(depot=HARBOR, day=FRI, start="10:00", end="14:00")
    q = quote(client, slot, OAKLINE, lat=33.78, lng=-118.20, bulky_items=2)
    assert {"code": "bulky_items", "amount_cents": 4900} in q["lines"]
    assert client.post("/v1/quotes", json={"slot_id": slot, "lat": 34.5, "lng": -118.2}, headers=OAKLINE).status_code == 400


def test_roster_lists_drivers_on_shift(client, world):
    world.driver()
    world.driver(name="Ben Okoro", phone="+13125550142", days=("2026-12-05",))
    roster = client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=FERNWAY).json()["data"]
    assert roster == [{"id": 1, "name": "Ana Ruiz", "phone": "+13125550141", "depot": "Brookside", "shift": "08:00-16:00", "stops": 0}]


def test_driver_list_masks_phone_numbers(client, world):
    world.driver()
    assert client.get("/v1/drivers", headers=FERNWAY).json()["data"][0]["phone"] == "+1312***0141"


def test_manifest_puts_stops_in_window_order(client, world, book, run_jobs):
    driver = world.driver()
    late, early = world.slot(start="12:00", end="14:00"), world.slot(start="08:00", end="10:00")
    first, second = book(late)["ref"], book(early)["ref"]
    run_jobs()
    stops = client.get(f"/v1/drivers/{driver}/manifest", params={"date": FRI}, headers=FERNWAY).json()["stops"]
    assert [s["ref"] for s in stops] == [second, first]
    assert stops[0]["eta"] > "08:00"
