"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_kilometre_samples_are_stored_in_metres(client, connected):
    user = connected([sample("2026-11-30T12:00:00Z", metres=5000.0, unit="km")])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=NORTHWIND)
    assert r.json()["data"][0]["distance_km"] == 5.0


def test_mile_samples_are_converted_too(client, connected, fake):
    user = connected([], sync=False)
    fake.add_subject("u1", [{"timestamp": "2026-11-30T12:00:00Z", "steps": 1000, "distance": {"value": 1.0, "unit": "mi"}, "calories": 40.0, "heart_rate": 70}])
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).status_code == 200
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=NORTHWIND)
    assert r.json()["data"][0]["distance_km"] == 1.609
