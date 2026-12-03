"""Request bodies. Responses are plain dicts built in app/domain (see view() functions)."""
from pydantic import BaseModel, Field


class OrderIn(BaseModel):
    slot_id: int | None = None
    hold_token: str | None = None
    customer_name: str = Field(min_length=1, max_length=120)
    customer_phone: str
    address: str = Field(min_length=3, max_length=300)
    lat: float
    lng: float
    items: int = Field(default=1, ge=1, le=200)
    bulky_items: int = Field(default=0, ge=0, le=20)


class QuoteIn(BaseModel):
    slot_id: int
    lat: float
    lng: float
    bulky_items: int = Field(default=0, ge=0, le=20)


class CancelIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class StatusIn(BaseModel):
    status: str
    note: str | None = Field(default=None, max_length=300)


class ClockIn(BaseModel):
    advance_minutes: float = Field(gt=0, le=60 * 24 * 7)


class OutageIn(BaseModel):
    minutes: int = Field(gt=0, le=24 * 60)
