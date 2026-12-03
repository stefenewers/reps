"""Demo data for the running server, rebuilt on every start (the fake provider lives in memory, so the database does too).

Two customer teams share the API: Northwind Health (120 users) and Acme Fitness (a few users). Four Northwind users are
connected to Fitlink with two weeks of synthetic samples (Nov 18 - Dec 1, 2026). All names, keys and data are made up.
"""
import hashlib
import logging
import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app import db, repository, service, webhooks
from app.providers import fitlink
from app.providers.fake_fitlink import FakeFitlink

log = logging.getLogger("pulse.seed")

TEAMS = [
    {"name": "Acme Fitness", "api_key": "pk_test_acme", "webhook_url": "mock://ok", "webhook_secret": "whsec_test_acme"},
    {"name": "Northwind Health", "api_key": "pk_test_northwind", "webhook_url": "mock://accepted", "webhook_secret": "whsec_test_northwind"},
]
FIRST_DAY, LAST_DAY = date(2026, 11, 18), date(2026, 12, 1)
SLOTS = [7, 12, 19, 21]  # local hours with a sample
OFF_WRIST = date(2026, 11, 26)  # nw_0001 left the watch on the charger: no heart rate that day
BAD_CLOCK = "2036-02-07T06:28:16Z"  # nw_0004's watch reset its clock once and sent one sample dated 2036


def _n(*parts) -> int:
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:8], 16)


def provider_samples(subject: str, tz: str, unit: str = "m", first: date = FIRST_DAY, last: date = LAST_DAY) -> list[dict]:
    """Samples as Fitlink sends them: UTC timestamps, distance in `unit`."""
    out = []
    day = first
    while day <= last:
        for hour in SLOTS:
            local = datetime(day.year, day.month, day.day, hour, 30, tzinfo=ZoneInfo(tz))
            steps = 600 + _n(subject, day, hour) % 2400
            metres = round(steps * 0.78, 1)
            out.append({
                "timestamp": local.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "steps": steps,
                "distance": {"value": metres if unit == "m" else round(metres / 1000, 3), "unit": unit},
                "calories": round(steps * 0.045, 1),
                "heart_rate": None if (subject == "nw_0001" and day == OFF_WRIST) else 62 + _n(subject, day, hour, "hr") % 48,
            })
        day += timedelta(days=1)
    return out


def seed() -> FakeFitlink:
    """Drop the database and rebuild the demo world. Returns the fake provider (installed as fitlink's transport)."""
    path = db.db_path()
    if path.exists():
        path.unlink()
    fake = FakeFitlink()
    fitlink.set_transport(fake)
    conn = db.connect()
    try:
        team_ids = [repository.insert_team(conn, t["name"], t["api_key"], t["webhook_url"], t["webhook_secret"]) for t in TEAMS]
        acme, northwind = team_ids
        # Interleaved sign-ups: ids 1-3 are Acme, then Northwind, with an Acme user every 25 ids.
        for i in range(1, 4):
            repository.insert_user(conn, acme, f"acme_{i:04d}", "Europe/London")
        for i in range(1, 121):
            repository.insert_user(conn, northwind, f"nw_{i:04d}", "America/Los_Angeles" if i <= 3 else "America/New_York")
            if i % 25 == 0:
                repository.insert_user(conn, acme, f"acme_{100 + i:04d}", "Europe/London")
        team = {"id": northwind, "webhook_url": TEAMS[1]["webhook_url"], "webhook_secret": TEAMS[1]["webhook_secret"]}
        # Four connected Northwind users. nw_0002 connected after Fitlink's v2.4 change: distances arrive in km.
        for client_id, unit, expired in [("nw_0001", "m", False), ("nw_0002", "km", False), ("nw_0003", "m", True), ("nw_0004", "m", False)]:
            user = repository.user_by_client_id(conn, northwind, client_id)
            samples = provider_samples(client_id, user["timezone"], unit)
            if client_id == "nw_0004":
                bad = dict(samples[-1], timestamp=BAD_CLOCK)
                samples.append(bad)
            fake.add_subject(client_id, samples)
            tokens = fake.issue_tokens(client_id)
            repository.insert_connection(conn, user["id"], "fitlink", tokens["access_token"], tokens["refresh_token"])
            if not expired:
                service.sync(conn, team, user["id"])
            else:
                fake._access[tokens["access_token"]] = (client_id, 0)  # connected yesterday: the access token has expired
        # nw_0004's watch uploaded Dec 2 after the last sync: the next sync should pick it up.
        nw4 = repository.user_by_client_id(conn, northwind, "nw_0004")
        fake.add_subject("nw_0004", provider_samples("nw_0004", nw4["timezone"], first=date(2026, 12, 2), last=date(2026, 12, 2)))
        conn.commit()
    finally:
        conn.close()
    webhooks.OUTBOX.clear()
    log.info("demo data ready: teams acme (pk_test_acme) and northwind (pk_test_northwind)")
    return fake


def seed_if_empty() -> None:
    if os.environ.get("PULSE_SEED", "1") != "0":
        seed()
