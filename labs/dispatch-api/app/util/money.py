"""Money is integer cents everywhere it is stored or returned. Rates may be fractional; round once per line."""
from decimal import ROUND_HALF_UP, Decimal


def round_cents(value: float) -> int:
    """Half-up, the way invoices round (Python's round() would give 2 for 2.5)."""
    return int(Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def fmt(cents: int, currency: str = "USD") -> str:
    sign = "-" if cents < 0 else ""
    return f"{sign}${abs(cents) // 100}.{abs(cents) % 100:02d}" if currency == "USD" else f"{cents} {currency} cents"
