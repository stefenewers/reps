"""Money: an integer number of minor units (cents) plus a lowercase ISO 4217 currency code. Never floats.

Rates are basis points (1 bps = 0.01 %, so 8.5 % is 850). A fraction of a cent rounds half up, away from zero, as the
API docs promise ("amounts round half up to the cent"): merchants reconcile our invoices against their own books.
"""
from app.errors import BadRequest

CURRENCIES = {"usd", "eur", "gbp"}


def check_currency(code: str | None) -> str:
    c = (code or "").lower()
    if c not in CURRENCIES:
        raise BadRequest(f"unsupported currency {code!r}: use one of {', '.join(sorted(CURRENCIES))}")
    return c


def _div_half_up(n: int, d: int) -> int:
    """n / d rounded half up (away from zero), in integers only."""
    q, r = divmod(abs(n), d)
    if 2 * r >= d:
        q += 1
    return q if n >= 0 else -q


def bps_of(amount: int, bps: int) -> int:
    """`bps` basis points of `amount` cents, to the nearest cent."""
    return _div_half_up(amount * bps, 10_000)


def prorate(amount: int, part: int, whole: int) -> int:
    """`part`/`whole` of `amount` cents (e.g. 14 of 30 days), to the nearest cent."""
    return _div_half_up(amount * part, whole)
