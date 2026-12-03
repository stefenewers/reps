"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import KESTREL, LUMEN


def subscribe(client, make_customer, headers):
    customer = make_customer(headers=headers)
    return client.post("/v1/subscriptions", json={"customer": customer["id"], "plan": "starter", "period_start": "2026-11-15"}, headers=headers).json()


def test_an_evening_change_counts_the_merchants_day(client, make_customer):
    sub = subscribe(client, make_customer, LUMEN)  # Los Angeles: 18:30 on Dec 1 is 02:30 UTC on Dec 2
    r = client.post(f"/v1/subscriptions/{sub['id']}/change_plan", json={"plan": "pro", "proration_date": "2026-12-01T18:30:00-08:00"}, headers=LUMEN)
    assert r.status_code == 200, r.text
    inv = r.json()["invoice"]
    assert [line["unit_amount"] for line in inv["lines"]] == [-1400, 4200]  # 14 of 30 days
    assert inv["memo"].startswith("Plan change on 2026-12-01")


def test_an_early_morning_change_east_of_utc(client, make_customer):
    sub = subscribe(client, make_customer, KESTREL)  # Berlin: 00:30 on Dec 5 is 23:30 UTC on Dec 4
    r = client.post(f"/v1/subscriptions/{sub['id']}/change_plan", json={"plan": "pro", "proration_date": "2026-12-04T23:30:00Z"}, headers=KESTREL)
    assert [line["unit_amount"] for line in r.json()["invoice"]["lines"]] == [-1000, 3000]  # 10 of 30 days
