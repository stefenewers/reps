"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI, HARBOR, OAKLINE


def test_the_roster_never_shows_another_tenants_drivers(client, world):
    world.driver()
    world.driver(depot=HARBOR, name="Dev Patel", phone="+15625550181", shift=("09:00", "17:00"))
    fernway = client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=FERNWAY).json()["data"]
    oakline = client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=OAKLINE).json()["data"]
    assert [d["name"] for d in fernway] == ["Ana Ruiz"]
    assert [d["name"] for d in oakline] == ["Dev Patel"]
    assert "+13125550141" not in str(oakline)


def test_a_tenant_with_nobody_on_shift_sees_nobody(client, world):
    world.driver()
    client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=FERNWAY)
    assert client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=OAKLINE).json()["data"] == []
