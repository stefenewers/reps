"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI


def test_cancelled_stops_do_not_fill_the_van(client, world, book, run_jobs, monkeypatch):
    monkeypatch.setenv("DISPATCH_MAX_STOPS", "4")
    world.driver()
    slot = world.slot(capacity=10)
    refs = [book(slot, customer_phone=f"+177355501{i:02d}")["ref"] for i in range(3)]
    run_jobs()
    client.post(f"/v1/orders/{refs[0]}/cancel", headers=FERNWAY)
    roster = client.get("/v1/drivers/on-shift", params={"date": FRI}, headers=FERNWAY).json()["data"]
    assert roster[0]["stops"] == 2


def test_a_driver_can_take_exactly_max_stops(client, world, book, run_jobs, monkeypatch):
    monkeypatch.setenv("DISPATCH_MAX_STOPS", "3")
    ana = world.driver()
    slot = world.slot(capacity=10)
    refs = [book(slot, customer_phone=f"+177355501{i:02d}")["ref"] for i in range(4)]
    run_jobs()
    drivers = [client.get(f"/v1/orders/{r}", headers=FERNWAY).json()["driver"] for r in refs]
    assert [d["id"] if d else None for d in drivers] == [ana, ana, ana, None]


def test_a_cancellation_makes_room_for_another_stop(client, world, book, run_jobs, monkeypatch):
    monkeypatch.setenv("DISPATCH_MAX_STOPS", "2")
    ana = world.driver()
    slot = world.slot(capacity=10)
    a, b = book(slot)["ref"], book(slot, customer_phone="+17735550198")["ref"]
    run_jobs()
    client.post(f"/v1/orders/{a}/cancel", headers=FERNWAY)
    c = book(slot, customer_phone="+17735550197")["ref"]
    run_jobs()
    assert client.get(f"/v1/orders/{c}", headers=FERNWAY).json()["driver"]["id"] == ana
