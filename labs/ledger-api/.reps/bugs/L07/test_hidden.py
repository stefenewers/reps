"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def page_through(client, limit, **params):
    seen, cursor = [], None
    for _ in range(50):
        body = client.get("/v1/invoices", params={"limit": limit, **params} | ({"cursor": cursor} if cursor else {}), headers=LUMEN).json()
        seen += [i["id"] for i in body["data"]]
        cursor = body["next_cursor"]
        if cursor is None:
            return seen
    raise AssertionError("pagination did not end")


def test_invoices_created_in_the_same_second_are_all_listed(client, clock, make_invoice):
    older = make_invoice()["id"]
    clock.frozen = True  # a billing run: every invoice gets the same created_at
    batch = [make_invoice()["id"] for _ in range(7)]
    clock.frozen = False
    newer = make_invoice()["id"]
    expected = [newer, *batch[::-1], older]
    assert page_through(client, 3) == expected
    assert page_through(client, 2, status="open") == expected
