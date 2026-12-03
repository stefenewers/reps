"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, HARBOR, OAKLINE


def test_quote_lines_always_add_up_to_the_total(client, world):
    slot = world.slot(depot=HARBOR, start="10:00", end="14:00")
    for i in range(40):
        body = {"slot_id": slot, "lat": 33.75 + i * 0.0013, "lng": -118.23 + i * 0.0011, "bulky_items": i % 3}
        q = client.post("/v1/quotes", json=body, headers=OAKLINE).json()
        assert sum(line["amount_cents"] for line in q["lines"]) == q["total_cents"], q


def test_the_charged_order_matches_its_lines(client, world, book):
    slot = world.slot(capacity=40)
    for i in range(12):
        order = book(slot, lat=41.84 + i * 0.0021, lng=-87.68 + i * 0.0017, customer_phone=f"+177355501{i:02d}")
        stored = client.get(f"/v1/orders/{order['ref']}", headers=FERNWAY).json()["price"]
        assert stored["total_cents"] == sum(line["amount_cents"] for line in stored["lines"])
