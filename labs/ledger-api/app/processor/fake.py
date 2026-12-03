"""An in-process stand-in for Tessera, the (fictional) card processor, so the lab runs offline.

It behaves like a real processor in the ways that matter here: a request with an Idempotency-Key it has already seen
returns the first result instead of moving money again, and the network can lose a response after the money moved.

Test cards:  tok_visa      approved
             tok_declined  declined (insufficient_funds)
             tok_expired   declined (expired_card)
             tok_flaky     approved, but the network drops every other response: the caller sees a timeout although
                           the charge went through (like a load balancer cutting a slow request)
"""
import itertools


class ProcessorTimeout(Exception):
    """No answer: the request may or may not have reached Tessera."""


class FakeTessera:
    def __init__(self):
        self.charges: list[dict] = []
        self.refunds: list[dict] = []
        self._seen: dict[str, tuple[int, dict]] = {}  # idempotency key -> the first (status, body)
        self._charge_ids = itertools.count(1)
        self._refund_ids = itertools.count(1)
        self._flaky_requests = 0

    def charges_for(self, account: str) -> list[dict]:
        return [c for c in self.charges if c["account"] == account]

    def request(self, method: str, path: str, body: dict, headers: dict) -> tuple[int, dict]:
        """Returns (status, body) like an HTTP call would, or raises ProcessorTimeout."""
        key = headers.get("Idempotency-Key", "")
        if (method, path) == ("POST", "/v1/charges"):
            if key not in self._seen:
                self._seen[key] = self._charge(body, key)
            if body["source"] == "tok_flaky":
                self._flaky_requests += 1
                if self._flaky_requests % 2 == 1:
                    raise ProcessorTimeout("read timed out after 10.0 s")
            return self._seen[key]
        if (method, path) == ("POST", "/v1/refunds"):
            if key not in self._seen:
                self._seen[key] = self._refund(body)
            return self._seen[key]
        return 404, {"error": {"code": "not_found"}}

    def _charge(self, body: dict, key: str) -> tuple[int, dict]:
        if body["source"] == "tok_declined":
            return 402, {"error": {"code": "card_declined", "decline_code": "insufficient_funds"}}
        if body["source"] == "tok_expired":
            return 402, {"error": {"code": "expired_card"}}  # a decline with its own code and no decline_code
        if body["source"] not in ("tok_visa", "tok_flaky"):
            return 400, {"error": {"code": "invalid_source"}}
        charge = {"id": f"ch_{next(self._charge_ids):04d}", "account": body["account"], "amount": body["amount"],
                  "currency": body["currency"], "source": body["source"], "description": body["description"],
                  "amount_refunded": 0, "idempotency_key": key}
        self.charges.append(charge)
        return 200, charge

    def _refund(self, body: dict) -> tuple[int, dict]:
        charge = next((c for c in self.charges if c["id"] == body["charge"]), None)
        if charge is None:
            return 404, {"error": {"code": "no_such_charge"}}
        charge["amount_refunded"] += body["amount"]
        refund = {"id": f"tre_{next(self._refund_ids):04d}", "charge": charge["id"], "amount": body["amount"]}
        self.refunds.append(refund)
        return 200, refund
