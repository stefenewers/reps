"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import hashlib
import hmac

from conftest import sample

SECRET = "whsec_test_northwind"


def check(delivery):
    t, v1 = (part.split("=", 1)[1] for part in delivery["headers"]["Pulse-Signature"].split(","))
    expected = hmac.new(SECRET.encode(), f"{t}.{delivery['body']}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(v1, expected)


def test_the_signature_verifies_over_the_raw_body(client, connected, deliveries):
    connected([sample("2026-11-30T09:00:00Z")])
    assert len(deliveries) == 1 and check(deliveries[0])


def test_every_retry_carries_a_valid_signature(client, connected, deliveries):
    deliveries.status = 503
    connected([sample("2026-11-30T09:00:00Z")])
    assert len(deliveries) == 3 and all(check(d) for d in deliveries)
