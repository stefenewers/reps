"""Outbound webhooks to customers. Delivery retries on failure; every attempt carries the same Idempotency-Key."""
import json
import logging
import uuid

log = logging.getLogger("pulse.webhooks")

MAX_ATTEMPTS = 3

# Where deliveries go. The lab has no network: `mock://` URLs answer with a fixed status, and everything is kept in
# OUTBOX so you can see exactly what a customer would have received (GET /v1/webhooks/outbox).
OUTBOX: list[dict] = []
MOCK_STATUS = {"mock://ok": 200, "mock://accepted": 202, "mock://down": 503}


def default_sender(url: str, body: str, headers: dict) -> int:
    status = MOCK_STATUS.get(url, 404)
    OUTBOX.append({"url": url, "status": status, "headers": headers, "body": json.loads(body)})
    return status


_sender = default_sender


def set_sender(sender) -> None:
    global _sender
    _sender = sender


def deliver(url: str | None, event_type: str, data: dict) -> dict:
    """Send one event, retrying up to MAX_ATTEMPTS. Returns {"id", "attempts", "delivered"}."""
    event_id = f"evt_{uuid.uuid4().hex[:12]}"
    if not url:
        return {"id": event_id, "attempts": 0, "delivered": False}
    body = json.dumps({"id": event_id, "type": event_type, "data": data})
    headers = {"Content-Type": "application/json", "Idempotency-Key": event_id}
    for attempt in range(1, MAX_ATTEMPTS + 1):
        status = _sender(url, body, headers)
        if 200 <= status < 300:
            log.info("webhook %s %s delivered on attempt %s (%s)", event_id, event_type, attempt, status)
            return {"id": event_id, "attempts": attempt, "delivered": True}
        log.warning("webhook %s %s attempt %s got %s: retrying", event_id, event_type, attempt, status)
    log.error("webhook %s %s gave up after %s attempts", event_id, event_type, MAX_ATTEMPTS)
    return {"id": event_id, "attempts": MAX_ATTEMPTS, "delivered": False}
