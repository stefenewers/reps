"""Opaque cursors for keyset pagination of invoices, newest first. A cursor names the last invoice the client has already
seen, as its (created_at, id)."""
import base64

from app.errors import BadRequest


def encode(created_at: str, invoice_id: int) -> str:
    return base64.urlsafe_b64encode(f"{created_at}|{invoice_id}".encode()).decode().rstrip("=")


def decode(cursor: str | None) -> tuple[str, int] | None:
    if not cursor:
        return None
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        created_at, invoice_id = raw.split("|")
        return created_at, int(invoice_id)
    except (ValueError, UnicodeDecodeError):
        raise BadRequest("cursor is not valid: pass back the next_cursor from the previous page unchanged")
