"""Outbound webhooks to merchants, signed with the merchant's webhook secret so they can trust them.

Every delivery carries   Ledger-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
Merchants check it over the raw request body exactly as it arrived, and reject a timestamp more than TOLERANCE seconds
from their own clock (replay protection). `verify` is the reference check from our docs.
"""
import hashlib
import hmac
import json
import logging
import uuid

from app import timeutil

log = logging.getLogger("ledger.webhooks")

MAX_ATTEMPTS = 3
TOLERANCE = 300

# The lab has no network: `mock://ok/...` answers 200 and `mock://down/...` answers 503. Every delivery is kept in OUTBOX
# so you can see exactly what a merchant would have received (GET /v1/webhooks/outbox).
OUTBOX: list[dict] = []


def default_sender(url: str, body: str, headers: dict) -> int:
    status = 200 if url.startswith("mock://ok") else 503 if url.startswith("mock://down") else 404
    OUTBOX.append({"url": url, "status": status, "headers": headers, "raw_body": body})
    return status


_sender = default_sender


def set_sender(sender) -> None:
    global _sender
    _sender = sender


def sign(secret: str, timestamp: int, raw_body: str) -> str:
    return hmac.new(secret.encode(), f"{timestamp}.{raw_body}".encode(), hashlib.sha256).hexdigest()


def verify(secret: str, header: str, raw_body: str, now: int) -> bool:
    try:
        parts = dict(p.split("=", 1) for p in header.split(","))
        t = int(parts["t"])
    except (KeyError, ValueError):
        return False
    if abs(now - t) > TOLERANCE:
        return False
    return hmac.compare_digest(sign(secret, t, raw_body), parts.get("v1", ""))


def send(merchant: dict, event_type: str, obj: dict) -> dict:
    """Send one event, retrying up to MAX_ATTEMPTS. Returns {"id", "attempts", "delivered"}."""
    now = int(timeutil.now().timestamp())
    event = {"id": f"evt_{uuid.uuid4().hex[:12]}", "type": event_type, "created": now, "data": {"object": obj}}
    url = merchant.get("webhook_url")
    if not url:
        return {"id": event["id"], "attempts": 0, "delivered": False}
    body = json.dumps(event)
    signature = sign(merchant["webhook_secret"], now, body)
    headers = {"Content-Type": "application/json", "Ledger-Signature": f"t={now},v1={signature}"}
    for attempt in range(1, MAX_ATTEMPTS + 1):
        status = _sender(url, body, headers)
        if 200 <= status < 300:
            log.info("webhook %s %s delivered on attempt %s (%s)", event["id"], event_type, attempt, status)
            return {"id": event["id"], "attempts": attempt, "delivered": True}
        log.warning("webhook %s %s attempt %s got %s: retrying", event["id"], event_type, attempt, status)
    log.error("webhook %s %s gave up after %s attempts", event["id"], event_type, MAX_ATTEMPTS)
    return {"id": event["id"], "attempts": MAX_ATTEMPTS, "delivered": False}
