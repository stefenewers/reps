"""Public ids: a prefix and the row id, e.g. in_0042. An id of the wrong kind is a 404, the same as an unknown id."""
from app.errors import NotFound

KINDS = {"cus": "customer", "in": "invoice", "pay": "payment", "re": "refund", "sub": "subscription", "acct": "account"}


def fmt(prefix: str, n: int | None) -> str | None:
    return None if n is None else f"{prefix}_{n:04d}"


def parse(prefix: str, value: str) -> int:
    head, _, tail = (value or "").partition("_")
    if head != prefix or not tail.isdigit():
        raise NotFound(f"{KINDS[prefix]} {value} not found")
    return int(tail)
