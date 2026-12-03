"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI, HARBOR, OAKLINE, SAT


def codes(client, slot, headers, lat, lng):
    r = client.post("/v1/quotes", json={"slot_id": slot, "lat": lat, "lng": lng}, headers=headers)
    assert r.status_code == 200, r.text
    return [line["code"] for line in r.json()["lines"]]


def test_a_tenant_that_turned_surge_off_pays_no_surge(client, world):
    slot = world.slot(depot=HARBOR, day=SAT, start="10:00", end="14:00")
    assert "weekend_surge" not in codes(client, slot, OAKLINE, 33.78, -118.20)
    assert client.get("/v1/flags", headers=OAKLINE).json()["flags"]["surge_pricing"] is False


def test_surge_still_applies_where_it_is_on(client, world):
    assert "weekend_surge" in codes(client, world.slot(day=SAT), FERNWAY, 41.86, -87.66)
    assert "weekend_surge" not in codes(client, world.slot(day=FRI), FERNWAY, 41.86, -87.66)


def test_a_tenant_false_beats_the_env_and_the_default(client, world, monkeypatch):
    monkeypatch.setenv("DISPATCH_FLAG_SURGE_PRICING", "1")
    slot = world.slot(depot=HARBOR, day=SAT, start="10:00", end="14:00")
    assert "weekend_surge" not in codes(client, slot, OAKLINE, 33.78, -118.20)
