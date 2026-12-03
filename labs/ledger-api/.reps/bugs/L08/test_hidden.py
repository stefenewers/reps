"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import KESTREL, LUMEN


def test_idempotency_keys_belong_to_one_merchant(client, make_invoice, pay, processor):
    lumen_invoice = make_invoice(lines=[(1, 14900)], name="Moss & Fern Florists")
    kestrel_invoice = make_invoice(lines=[(1, 4900)], headers=KESTREL, name="Studio Okonkwo")
    first = pay(lumen_invoice["id"], key="order-1042").json()
    r = pay(kestrel_invoice["id"], headers=KESTREL, key="order-1042")
    assert r.status_code == 200, r.text
    theirs = r.json()
    assert theirs["id"] != first["id"]
    assert theirs["invoice"] == kestrel_invoice["id"] and theirs["billing"]["name"] == "Studio Okonkwo"
    assert client.get(f"/v1/invoices/{kestrel_invoice['id']}", headers=KESTREL).json()["status"] == "paid"
    assert len(processor.charges) == 2


def test_a_replay_within_one_merchant_still_works(client, make_invoice, pay):
    inv = make_invoice()
    first = pay(inv["id"], key="order-7").json()
    assert pay(inv["id"], key="order-7").json() == first
