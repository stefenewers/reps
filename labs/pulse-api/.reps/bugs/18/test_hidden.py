"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import json

from conftest import sample


def test_the_body_has_the_documented_keys(client, connected, deliveries):
    connected([sample("2026-11-30T09:00:00Z")])
    body = json.loads(deliveries[0]["body"])
    assert body.get("type") == "daily.data.updated", body
    assert body["id"] == deliveries[0]["headers"]["Idempotency-Key"]
    assert set(body["data"]) == {"user_id", "provider", "samples"}


def test_every_retry_carries_the_type(client, connected, deliveries):
    deliveries.status = 503
    connected([sample("2026-11-30T09:00:00Z")])
    assert len(deliveries) == 3 and all(json.loads(d["body"]).get("type") == "daily.data.updated" for d in deliveries)
