"""Unit conversions in one place. Storage is SI (metres); the public API reports kilometres."""

METRES_PER_KM = 1000
METRES_PER_MILE = 1609.344


def km_from_m(metres: float) -> float:
    return round(metres / METRES_PER_KM, 3)


def m_from_provider(value: float, unit: str) -> float:
    """Providers report distance in their own unit; store metres."""
    if unit == "m":
        return float(value)
    if unit == "km":
        return float(value) * METRES_PER_KM
    if unit == "mi":
        return float(value) * METRES_PER_MILE
    raise ValueError(f"unknown distance unit {unit!r}")
