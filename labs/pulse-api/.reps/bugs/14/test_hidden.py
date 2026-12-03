"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND


def test_ops_can_raise_the_limit(client, monkeypatch):
    monkeypatch.setenv("PULSE_RATE_LIMIT", "130")
    codes = [client.get("/v1/users", params={"limit": 1}, headers=NORTHWIND).status_code for _ in range(125)]
    assert codes.count(200) == 125


def test_ops_can_lower_the_limit(client, monkeypatch):
    monkeypatch.setenv("PULSE_RATE_LIMIT", "2")
    codes = [client.get("/v1/users", headers=NORTHWIND).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
