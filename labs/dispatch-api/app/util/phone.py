"""Phone numbers: E.164 in, masked in logs. Never log a full number."""
import re

from app.core.errors import BadRequest

E164 = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize(raw: str) -> str:
    digits = re.sub(r"[\s().-]", "", raw or "")
    if digits and not digits.startswith("+") and len(digits) == 10:
        digits = "+1" + digits  # a bare US number
    if not E164.match(digits):
        raise BadRequest(f"phone must be E.164 like +13125550100, got {raw!r}")
    return digits


def mask(number: str) -> str:
    """+13125550141 -> +1312***0141"""
    return number[:5] + "***" + number[-4:] if len(number) > 9 else "***"
