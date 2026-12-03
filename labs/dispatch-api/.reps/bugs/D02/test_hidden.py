"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import ADMIN, FERNWAY, jobs, sent


def test_a_failed_send_waits_for_its_backoff(client, world, book, run_jobs):
    world.driver()
    ref = book(world.slot())["ref"]
    client.post("/v1/admin/sms/outage", json={"minutes": 10}, headers=ADMIN)
    summary = run_jobs()
    assert summary["dead"] == 0
    notify = [j for j in jobs(client) if j["kind"] == "notify"][0]
    assert notify["status"] == "pending" and notify["attempts"] == 1
    assert notify["run_after"] == "2026-12-03T15:00:30Z"
    client.post("/v1/admin/clock", json={"advance_minutes": 11}, headers=ADMIN)
    run_jobs()
    notify = [j for j in jobs(client) if j["kind"] == "notify"][0]
    assert notify["status"] == "done" and notify["attempts"] == 2
    assert ref in sent(client, FERNWAY)[0]["body"]


def test_backoff_doubles_between_attempts(client, world, book, run_jobs):
    book(world.slot())
    client.post("/v1/admin/sms/outage", json={"minutes": 60}, headers=ADMIN)
    run_jobs()
    client.post("/v1/admin/clock", json={"advance_minutes": 0.5}, headers=ADMIN)
    run_jobs()
    notify = [j for j in jobs(client) if j["kind"] == "notify"][0]
    assert notify["attempts"] == 2 and notify["run_after"] == "2026-12-03T15:01:30Z"
