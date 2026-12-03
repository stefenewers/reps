"""Idempotency keys: the Idempotency-Key header on POST /v1/payments and POST /v1/refunds.

The first successful response is stored under (merchant, key). A later request from the same merchant with the same key
gets that response back and moves no money, so a client can retry safely after a timeout. Merchants choose their own
keys (often an order number), so two merchants can use the same key.
"""
import json

from app import repository, timeutil


def lookup(conn, merchant_id: int, key: str) -> dict | None:
    row = repository.get_idempotent(conn, merchant_id, key)
    return None if row is None else json.loads(row["response"])


def store(conn, merchant_id: int, key: str, response: dict) -> None:
    repository.insert_idempotent(conn, merchant_id, key, json.dumps(response), timeutil.iso(timeutil.now()))
