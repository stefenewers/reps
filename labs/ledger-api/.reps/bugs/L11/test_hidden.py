"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def invoice_for(client, customer_id, amount=4900):
    body = {"customer": customer_id, "lines": [{"description": "Plan", "quantity": 1, "unit_amount": amount}]}
    inv = client.post("/v1/invoices", json=body, headers=LUMEN).json()
    return client.post(f"/v1/invoices/{inv['id']}/finalize", headers=LUMEN).json()["id"]


def ids(client, **params):
    body = client.get("/v1/invoices", params=params, headers=LUMEN).json()
    return [i["id"] for i in body["data"]], body["next_cursor"]


def test_the_customer_filter_returns_only_that_customers_invoices(client, make_customer, make_invoice):
    ashford, other = make_customer("Ashford Legal")["id"], make_customer("Juniper Books")["id"]
    first = invoice_for(client, ashford)
    invoice_for(client, other)
    second = invoice_for(client, ashford, 3500)
    for _ in range(3):
        make_invoice()
    assert ids(client, customer=ashford) == ([second, first], None)
    assert ids(client, customer=ashford, status="open") == ([second, first], None)
    assert len(ids(client, customer=other)[0]) == 1


def test_the_customer_filter_pages_and_matches_nothing_for_an_unknown_customer(client, make_customer, make_invoice):
    ashford = make_customer("Ashford Legal")["id"]
    made = [invoice_for(client, ashford) for _ in range(3)]
    make_invoice()
    page, cursor = ids(client, customer=ashford, limit=2)
    rest, end = ids(client, customer=ashford, limit=2, cursor=cursor)
    assert page + rest == made[::-1] and end is None
    assert ids(client, customer="cus_9999") == ([], None)
