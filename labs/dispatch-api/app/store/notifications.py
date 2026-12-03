"""The SMS outbox: every message the (fake) provider accepted. SQL only."""
from app.store.db import rows


def insert(conn, tenant_id: int, order_id: int | None, provider_id: str, to_phone: str, body: str, sent_at: str) -> int:
    return conn.execute(
        "INSERT INTO sms (tenant_id, order_id, provider_id, to_phone, body, sent_at) VALUES (?, ?, ?, ?, ?, ?)",
        (tenant_id, order_id, provider_id, to_phone, body, sent_at),
    ).lastrowid


def count(conn) -> int:
    return conn.execute("SELECT COUNT(*) FROM sms").fetchone()[0]


def for_tenant(conn, tenant_id: int, limit: int = 100) -> list[dict]:
    return rows(conn.execute(
        """SELECT m.provider_id, o.ref AS order_ref, m.to_phone, m.body, m.sent_at FROM sms m LEFT JOIN orders o ON o.id = m.order_id
           WHERE m.tenant_id = ? ORDER BY m.id DESC LIMIT ?""",
        (tenant_id, limit),
    ))


def all_recent(conn, limit: int = 100) -> list[dict]:
    return rows(conn.execute("SELECT * FROM sms ORDER BY id DESC LIMIT ?", (limit,)))
