"""Client for Tessera, the card processor: charges and refunds, retrying when a request times out.

A timeout does not mean the request failed: Tessera may have moved the money and only the answer was lost. Retrying is
safe only because a retry carries the same Idempotency-Key, which makes Tessera return the first result.
"""
import logging
import uuid

from app.errors import ProcessorError
from app.processor.fake import FakeTessera, ProcessorTimeout

log = logging.getLogger("ledger.processor")

MAX_ATTEMPTS = 3

# What answers our HTTP-like calls: the in-process FakeTessera here, a real HTTP client in production.
_transport = FakeTessera()


def set_transport(transport) -> None:
    global _transport
    _transport = transport


def get_transport():
    return _transport


class CardDeclined(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def charge(amount: int, currency: str, source: str, account: str, description: str, idempotency_key: str | None = None) -> dict:
    body = {"amount": amount, "currency": currency, "source": source, "account": account, "description": description}
    return _post("/v1/charges", body, idempotency_key)


def refund(charge_id: str, amount: int, idempotency_key: str | None = None) -> dict:
    return _post("/v1/refunds", {"charge": charge_id, "amount": amount}, idempotency_key)


def _post(path: str, body: dict, idempotency_key: str | None) -> dict:
    for attempt in range(1, MAX_ATTEMPTS + 1):
        key = idempotency_key or f"auto_{uuid.uuid4().hex[:12]}"  # Tessera wants a key on every request
        try:
            status, data = _transport.request("POST", path, body, {"Idempotency-Key": key})
        except ProcessorTimeout as e:
            log.warning("tessera timeout on POST %s (attempt %s of %s, key %s): %s", path, attempt, MAX_ATTEMPTS, key, e)
            continue
        if status == 402:
            raise CardDeclined(data["error"].get("decline_code") or data["error"]["code"])
        if status >= 400:
            raise ProcessorError(f"tessera returned {status}: {data['error']['code']}")
        return data
    raise ProcessorError(f"tessera did not answer after {MAX_ATTEMPTS} attempts")
