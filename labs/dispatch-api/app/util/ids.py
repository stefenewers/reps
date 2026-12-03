"""Human-friendly identifiers: order refs (FW-1001), tracking codes, hold tokens, provider message ids."""
import hashlib
import secrets

TRACKING_SALT = "dispatch-lab"


def order_ref(prefix: str, n: int) -> str:
    return f"{prefix}-{1000 + n}"


def tracking_code(ref: str) -> str:
    """Stable per order, not guessable from the ref alone."""
    return "trk_" + hashlib.sha256(f"{TRACKING_SALT}|{ref}".encode()).hexdigest()[:10]


def hold_token() -> str:
    return "hold_" + secrets.token_hex(6)


def message_id(n: int) -> str:
    return f"rt_msg_{n:06d}"
