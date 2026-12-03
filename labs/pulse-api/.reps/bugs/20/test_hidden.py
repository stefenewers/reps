"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND


def test_spaces_around_an_existing_id_are_a_409(client, make_user):
    make_user("u1")
    for spaced in ["u1 ", " u1", "  u1  "]:
        r = client.post("/v1/users", json={"client_user_id": spaced}, headers=NORTHWIND)
        assert r.status_code == 409, (spaced, r.text)
    assert [u["client_user_id"] for u in client.get("/v1/users", headers=NORTHWIND).json()["data"]] == ["u1"]


def test_a_new_id_is_stored_without_spaces(client):
    r = client.post("/v1/users", json={"client_user_id": " u2 "}, headers=NORTHWIND)
    assert r.status_code == 201 and r.json()["client_user_id"] == "u2"
    assert client.post("/v1/users", json={"client_user_id": "   "}, headers=NORTHWIND).status_code in (400, 422)
