"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import re

from conftest import NORTHWIND

ISO_UTC = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")


def test_a_new_user_has_a_created_at(client, make_user):
    user = make_user("u1")
    assert user["created_at"] is not None and ISO_UTC.match(user["created_at"]), user
    assert client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["created_at"] == user["created_at"]


def test_every_user_in_the_list_has_a_created_at(client, make_user):
    for i in range(3):
        make_user(f"u{i}")
    users = client.get("/v1/users", headers=NORTHWIND).json()["data"]
    assert len(users) == 3 and all(ISO_UTC.match(u["created_at"] or "") for u in users)
