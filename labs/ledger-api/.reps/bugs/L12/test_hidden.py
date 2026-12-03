"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from datetime import date

import pytest

from app import timeutil
from conftest import LUMEN

CASES = [
    ("2027-01-31", "2027-02-28"),
    ("2027-01-30", "2027-02-28"),
    ("2026-10-31", "2026-11-30"),
    ("2028-01-31", "2028-02-29"),  # leap year
    ("2026-12-31", "2027-01-31"),
    ("2026-11-15", "2026-12-15"),
]


@pytest.mark.parametrize("start,end", CASES)
def test_a_period_ends_on_the_same_day_next_month_or_that_months_last_day(client, make_customer, start, end):
    r = client.post("/v1/subscriptions", json={"customer": make_customer()["id"], "plan": "starter", "period_start": start}, headers=LUMEN)
    assert r.status_code == 201, r.text
    assert (r.json()["period_start"], r.json()["period_end"]) == (start, end)


def test_add_month_clamps_to_the_next_months_length():
    assert timeutil.add_month(date(2027, 1, 31)) == date(2027, 2, 28)
    assert timeutil.add_month(date(2027, 3, 31)) == date(2027, 4, 30)
    assert timeutil.add_month(date(2027, 2, 28)) == date(2027, 3, 28)
    assert timeutil.add_month(date(2026, 12, 31)) == date(2027, 1, 31)
