"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND


def test_an_empty_timezone_is_a_400(client):
    r = client.post("/v1/users", json={"client_user_id": "u1", "timezone": ""}, headers=NORTHWIND)
    assert r.status_code == 400, r.text
    assert "timezone" in r.json()["detail"]


def test_malformed_names_are_400s_and_leaving_it_out_is_utc(client):
    for tz in ["Europe/London/", "/etc/localtime", "Europe/../UTC"]:
        r = client.post("/v1/users", json={"client_user_id": "u1", "timezone": tz}, headers=NORTHWIND)
        assert r.status_code == 400, (tz, r.text)
    r = client.post("/v1/users", json={"client_user_id": "u1"}, headers=NORTHWIND)
    assert r.status_code == 201 and r.json()["timezone"] == "UTC"
