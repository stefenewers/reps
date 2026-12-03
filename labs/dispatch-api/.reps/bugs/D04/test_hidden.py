"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FRI, HARBOR, OAKLINE


def test_an_evening_slot_on_the_west_coast_gets_the_evening_driver(client, world, book, run_jobs):
    world.driver(depot=HARBOR, name="Dev Patel", phone="+15625550181", shift=("09:00", "17:00"), days=(FRI, "2026-12-05"))
    erin = world.driver(depot=HARBOR, name="Erin Walsh", phone="+15625550182", shift=("14:00", "21:00"), days=(FRI, "2026-12-05"))
    ref = book(world.slot(depot=HARBOR, start="18:00", end="20:00", capacity=3), headers=OAKLINE, depot=HARBOR)["ref"]
    run_jobs()
    order = client.get(f"/v1/orders/{ref}", headers=OAKLINE).json()
    assert order["status"] == "assigned" and order["driver"]["id"] == erin


def test_a_shift_on_the_next_day_does_not_cover_tonight(client, world, book, run_jobs):
    world.driver(depot=HARBOR, name="Erin Walsh", phone="+15625550182", shift=("17:00", "23:00"), days=("2026-12-05",))
    ref = book(world.slot(depot=HARBOR, start="18:00", end="20:00"), headers=OAKLINE, depot=HARBOR)["ref"]
    run_jobs()
    assert client.get(f"/v1/orders/{ref}", headers=OAKLINE).json()["status"] == "scheduled"
