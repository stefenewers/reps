"""Existing behavior: the background queue (driver assignment, text messages) and feature flags."""
from conftest import FERNWAY, OAKLINE, jobs, sent


def test_booking_queues_a_text_and_a_driver(client, world, book, run_jobs):
    ana = world.driver()
    ref = book(world.slot())["ref"]
    assert [j["kind"] for j in jobs(client, "pending")] == ["notify", "assign_driver"]
    summary = run_jobs()
    assert summary["dead"] == 0 and summary["retrying"] == 0
    assert client.get(f"/v1/orders/{ref}", headers=FERNWAY).json()["driver"] == {"id": ana, "name": "Ana Ruiz"}
    assert ref in sent(client)[0]["body"] and sent(client)[0]["body"].startswith("Fernway: ")


def test_no_driver_on_shift_leaves_the_order_scheduled(client, world, book, run_jobs):
    world.driver(shift=("12:00", "16:00"))  # starts after the 10:00-12:00 window
    ref = book(world.slot())["ref"]
    run_jobs()
    assert client.get(f"/v1/orders/{ref}", headers=FERNWAY).json()["status"] == "scheduled"
    job = [j for j in jobs(client) if j["kind"] == "assign_driver"][0]
    assert "no driver on shift" in job["last_error"]


def test_out_for_delivery_text_uses_the_first_name_only(client, world, book, run_jobs):
    world.driver()
    ref = book(world.slot())["ref"]
    run_jobs()
    client.post(f"/v1/orders/{ref}/status", json={"status": "out_for_delivery"}, headers=FERNWAY)
    run_jobs()
    body = sent(client)[0]["body"]
    assert body.startswith("Fernway: Ana is on the way") and "Ruiz" not in body and "555" not in body


def test_auto_assign_kill_switch_from_env(client, world, book, monkeypatch):
    monkeypatch.setenv("DISPATCH_FLAG_AUTO_ASSIGN", "0")
    book(world.slot())
    assert [j["kind"] for j in jobs(client)] == ["notify"]


def test_flags_endpoint(client):
    assert client.get("/v1/flags", headers=FERNWAY).json()["flags"]["surge_pricing"] is True
    assert client.get("/v1/flags", headers=OAKLINE).json()["flags"]["auto_assign"] is True
