"""A fake SMS provider ("Relaytext"), in-process and offline. Accepted messages land in the sms table, which is the
outbox you can read (GET /v1/notifications, or GET /v1/admin/sms for every tenant).

To rehearse a provider incident, POST /v1/admin/sms/outage {"minutes": 10}: until the lab clock passes that point,
every send fails with a 503, as the real provider does during an outage.
"""
from datetime import timedelta

from app.core import clock, logs
from app.store import notifications, tenants
from app.util import ids, phone

log = logs.get("sms")


class SmsUnavailable(Exception):
    """The provider could not take the message right now (5xx). Safe to retry."""


def start_outage(conn, minutes: int) -> str:
    until = clock.iso(clock.now() + timedelta(minutes=minutes))
    tenants.lab_set(conn, "sms_outage_until", until)
    log.warning("relaytext outage simulated until %s", until)
    return until


def send(conn, tenant: dict, order_id: int | None, to: str, body: str) -> str:
    outage = tenants.lab_get(conn, "sms_outage_until")
    if outage and clock.now_iso() < outage:
        raise SmsUnavailable("relaytext 503 service unavailable")
    provider_id = ids.message_id(notifications.count(conn) + 1)
    notifications.insert(conn, tenant["id"], order_id, provider_id, to, f"{tenant['sms_sender']}: {body}", clock.now_iso())
    log.info("sms %s accepted to=%s chars=%s", provider_id, phone.mask(to), len(body))
    return provider_id
