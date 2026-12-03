"""Existing behavior: auth, invoices, totals and listing. Keep these green while you work."""
from conftest import KESTREL, LUMEN


def test_health_and_api_keys(client):
    assert client.get("/health").json() == {"ok": True}
    assert client.get("/v1/invoices").status_code == 401
    assert client.get("/v1/invoices", headers={"x-api-key": "pk_wrong"}).status_code == 401


def test_request_id_is_echoed(client):
    assert client.get("/health", headers={"X-Request-ID": "trace-1"}).headers["X-Request-ID"] == "trace-1"


def test_totals_with_tax(make_invoice):
    inv = make_invoice(lines=[(2, 1500), (1, 1000)], tax_rate_bps=1000)
    assert (inv["subtotal"], inv["tax"], inv["total"], inv["amount_due"]) == (4000, 400, 4400, 4400)
    assert inv["currency"] == "usd" and inv["status"] == "open"


def test_totals_with_a_discount(make_invoice):
    inv = make_invoice(lines=[(1, 5000)], discount_bps=2000)
    assert (inv["subtotal"], inv["discount"], inv["tax"], inv["total"]) == (5000, 1000, 0, 4000)


def test_status_machine(client, make_invoice):
    draft = make_invoice(finalize=False)
    assert draft["status"] == "draft" and draft["amount_due"] == 0
    assert client.post(f"/v1/invoices/{draft['id']}/void", headers=LUMEN).json()["status"] == "void"
    assert client.post(f"/v1/invoices/{draft['id']}/void", headers=LUMEN).status_code == 409
    assert client.post(f"/v1/invoices/{draft['id']}/finalize", headers=LUMEN).status_code == 409
    open_ = make_invoice()
    assert client.post(f"/v1/invoices/{open_['id']}/void", headers=LUMEN).json()["status"] == "void"


def test_another_merchants_invoice_is_404(client, make_invoice):
    inv = make_invoice(headers=KESTREL)
    assert client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).status_code == 404
    assert client.get("/v1/invoices/pay_0001", headers=LUMEN).status_code == 404


def test_list_pages_newest_first_and_filters(client, make_invoice):
    made = [make_invoice()["id"] for _ in range(5)]
    make_invoice(finalize=False)
    make_invoice(headers=KESTREL)
    seen, cursor = [], None
    for _ in range(10):
        body = client.get("/v1/invoices", params={"status": "open", "limit": 2} | ({"cursor": cursor} if cursor else {}), headers=LUMEN).json()
        seen += [i["id"] for i in body["data"]]
        cursor = body["next_cursor"]
        if cursor is None:
            break
    assert seen == made[::-1]


def test_list_validates_its_parameters(client):
    assert client.get("/v1/invoices", params={"cursor": "%%%"}, headers=LUMEN).status_code == 400
    assert client.get("/v1/invoices", params={"limit": 0}, headers=LUMEN).status_code == 400
    assert client.get("/v1/invoices", params={"status": "late"}, headers=LUMEN).status_code == 400
