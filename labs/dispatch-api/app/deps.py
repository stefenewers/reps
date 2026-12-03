"""FastAPI dependencies shared by the routers: the database connection and who is calling."""
from fastapi import Depends, Header

from app.core.config import get_settings
from app.core.errors import Unauthorized
from app.store import tenants
from app.store.db import get_conn


def current_tenant(x_api_key: str | None = Header(default=None), conn=Depends(get_conn)) -> dict:
    """The tenant that owns the x-api-key. Every tenant route uses this and passes the tenant down."""
    tenant = tenants.by_key(conn, x_api_key) if x_api_key else None
    if tenant is None:
        raise Unauthorized("missing or unknown x-api-key")
    return tenant


def require_admin(x_admin_key: str | None = Header(default=None)) -> None:
    """Internal operations (jobs, clock, SMS outage). Not for customers."""
    if x_admin_key != get_settings().admin_key:
        raise Unauthorized("missing or wrong x-admin-key")
