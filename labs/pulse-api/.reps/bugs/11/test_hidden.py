"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND

from app import ratelimit


def limited(monkeypatch, limit=2):
    now = [1000.0]
    monkeypatch.setattr(ratelimit, "clock", lambda: now[0])
    monkeypatch.setattr(ratelimit, "DEFAULT_LIMIT", limit)
    return now


def test_retry_after_is_the_time_until_the_window_resets(client, monkeypatch):
    now = limited(monkeypatch)
    for _ in range(2):
        assert client.get("/v1/users", headers=NORTHWIND).status_code == 200
    now[0] += 0.5
    r = client.get("/v1/users", headers=NORTHWIND)
    assert r.status_code == 429 and r.headers["Retry-After"] == "60"
    now[0] = 1045.0
    assert client.get("/v1/users", headers=NORTHWIND).headers["Retry-After"] == "15"


def test_waiting_retry_after_gets_you_through(client, monkeypatch):
    now = limited(monkeypatch)
    for _ in range(2):
        client.get("/v1/users", headers=NORTHWIND)
    now[0] += 3
    r = client.get("/v1/users", headers=NORTHWIND)
    assert r.status_code == 429
    now[0] += int(r.headers["Retry-After"])
    assert client.get("/v1/users", headers=NORTHWIND).status_code == 200
