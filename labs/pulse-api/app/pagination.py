"""Opaque cursors for keyset pagination. A cursor names the last item the client has already seen."""
import base64

from app.errors import BadRequest


def encode(last_id: int) -> str:
    return base64.urlsafe_b64encode(f"u:{last_id}".encode()).decode().rstrip("=")


def decode(cursor: str | None) -> int:
    if not cursor:
        return 0
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        kind, value = raw.split(":", 1)
        if kind != "u":
            raise ValueError
        return int(value)
    except (ValueError, UnicodeDecodeError):
        raise BadRequest("cursor is not valid: pass back the next_cursor from the previous page unchanged")
