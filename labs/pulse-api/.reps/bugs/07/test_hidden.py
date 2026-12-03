"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import sample


def test_any_2xx_is_a_delivery(client, connected, deliveries):
    deliveries.status = 202
    connected([sample("2026-11-30T12:00:00Z")])
    assert len(deliveries) == 1


def test_failures_still_retry_with_the_same_key(client, connected, deliveries):
    deliveries.status = 503
    connected([sample("2026-11-30T12:00:00Z")])
    assert len(deliveries) == 3
    assert len({d["headers"]["Idempotency-Key"] for d in deliveries}) == 1
