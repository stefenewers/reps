"""Feature flags.

A flag's value comes from, in order: the tenant's own setting (the `flags` JSON on the tenant row, set by Customer
Success when a contract says so), then the environment (DISPATCH_FLAG_<NAME>=1/0, for a global kill switch), then the
default below.
"""
from dataclasses import dataclass

from app.core.config import env_bool


@dataclass(frozen=True)
class Flag:
    default: bool
    description: str


FLAGS = {
    "surge_pricing": Flag(True, "Weekend surcharge on Saturday and Sunday slots"),
    "auto_assign": Flag(True, "Queue driver assignment as soon as an order is booked"),
    "eta_sms": Flag(True, "Text the customer when the driver sets off"),
    "fuel_surcharge": Flag(True, "Fuel surcharge line on quotes"),
}


def enabled(name: str, tenant: dict | None = None) -> bool:
    flag = FLAGS[name]  # an unknown name is a programming error, not a quiet False
    overrides = (tenant or {}).get("flags") or {}
    override = overrides.get(name)
    if override is not None:
        return bool(override)
    return env_bool(f"DISPATCH_FLAG_{name.upper()}", flag.default)


def snapshot(tenant: dict | None = None) -> dict[str, bool]:
    return {name: enabled(name, tenant) for name in FLAGS}
