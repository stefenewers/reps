"""Business rules. No SQL (repository.py) and no status codes (main.py)."""
import logging
from datetime import timedelta

from app import cache, pagination, repository, timeutil, units, webhooks
from app.errors import BadRequest, Conflict, NotFound, ProviderError
from app.providers.fitlink import FitlinkClient

log = logging.getLogger("pulse.service")

PROVIDERS = {"fitlink"}
MAX_PAGE = 100
CLOCK_SKEW = timedelta(minutes=5)  # how far ahead of our clock a device may be before we distrust its timestamps


# Users -------------------------------------------------------------------------------------------------------------

def create_user(conn, team: dict, client_user_id: str, tz: str) -> dict:
    timeutil.check_timezone(tz)
    if repository.user_by_client_id(conn, team["id"], client_user_id):
        raise Conflict(f"a user with client_user_id {client_user_id!r} already exists")
    user_id = repository.insert_user(conn, team["id"], client_user_id, tz)
    log.info("user created id=%s team=%s", user_id, team["id"])
    return get_user(conn, team, user_id)


def get_user(conn, team: dict, user_id: int) -> dict:
    user = repository.get_user(conn, team["id"], user_id)
    if user is None:
        raise NotFound(f"user {user_id} not found")
    user["connections"] = repository.connections_for_user(conn, user_id)
    return user


def list_users(conn, team: dict, limit: int, cursor: str | None) -> dict:
    """One page of the team's users, oldest first. `next_cursor` is None on the last page."""
    if not 1 <= limit <= MAX_PAGE:
        raise BadRequest(f"limit must be between 1 and {MAX_PAGE}")
    after = pagination.decode(cursor)
    rows = repository.users_after(conn, team["id"], after, limit + 1)  # one extra row tells us whether more exist
    page = rows[:limit]
    next_cursor = pagination.encode(page[-1]["id"]) if len(rows) > limit else None
    return {"data": page, "next_cursor": next_cursor}


# Connections and sync ----------------------------------------------------------------------------------------------

def connect_provider(conn, team: dict, user_id: int, provider: str, access_token: str, refresh_token: str) -> dict:
    get_user(conn, team, user_id)
    if provider not in PROVIDERS:
        raise BadRequest(f"unknown provider {provider!r}")
    if repository.get_connection(conn, user_id, provider):
        raise Conflict(f"user {user_id} is already connected to {provider}")
    repository.insert_connection(conn, user_id, provider, access_token, refresh_token)
    log.info("connected user=%s provider=%s", user_id, provider)
    return get_user(conn, team, user_id)


def sync(conn, team: dict, user_id: int, provider: str = "fitlink") -> dict:
    """Pull new samples from the provider, store them, and tell the customer by webhook."""
    get_user(conn, team, user_id)
    c = repository.get_connection(conn, user_id, provider)
    if c is None:
        raise NotFound(f"user {user_id} has no {provider} connection")
    client = FitlinkClient(c["access_token"], c["refresh_token"], on_refresh=lambda a, r: repository.save_tokens(conn, c["id"], a, r))
    try:
        fetched = client.samples_since(c["last_synced"] or "")
    except ProviderError as e:
        if e.auth:
            repository.set_connection_status(conn, c["id"], "error")
            conn.commit()  # keep the error status even though the request fails
        log.error("sync failed user=%s provider=%s: %s", user_id, provider, e)
        raise
    # A watch with a wrong clock can report samples from the future. Keep them out of the data and out of the cursor.
    horizon = timeutil.to_iso(timeutil.utc_now() + CLOCK_SKEW)
    samples = [s for s in fetched if s["ts"] <= horizon]
    if len(samples) < len(fetched):
        log.warning("sync user=%s provider=%s: ignored %s sample(s) dated in the future (latest %s)", user_id, provider, len(fetched) - len(samples), max(s["ts"] for s in fetched))
    written = repository.upsert_samples(conn, user_id, provider, samples)
    latest = max([s["ts"] for s in samples], default=c["last_synced"])
    repository.set_connection_status(conn, c["id"], "active", latest)
    cache.invalidate_user(team["id"], user_id)
    log.info("synced user=%s provider=%s samples=%s", user_id, provider, written)
    hook = webhooks.deliver(team.get("webhook_url"), "daily.data.updated", {"user_id": user_id, "provider": provider, "samples": written}, team.get("webhook_secret"))
    return {"user_id": user_id, "provider": provider, "samples": written, "webhook": hook}


# Activity ----------------------------------------------------------------------------------------------------------

def daily_activity(conn, team: dict, user_id: int, start: str, end: str) -> list[dict]:
    """Daily totals for each day from `start` to `end` inclusive, in the user's own time zone. Days with no data are omitted."""
    user = get_user(conn, team, user_id)
    first, last = timeutil.parse_day(start, "start"), timeutil.parse_day(end, "end")
    if last < first:
        raise BadRequest("end must be on or after start")
    if (last - first).days > 92:
        raise BadRequest("ranges are limited to 93 days")
    key = (team["id"], user_id, first.isoformat(), last.isoformat())
    cached = cache.get(key)
    if cached is not None:
        return cached
    days: dict[str, dict] = {}
    for s in repository.samples_for_user(conn, user_id):
        day = timeutil.local_day(s["ts"], user["timezone"])
        if not first.isoformat() <= day <= last.isoformat():
            continue
        d = days.setdefault(day, {"steps": 0, "distance_m": 0.0, "calories": 0.0, "heart_rate": []})
        d["steps"] += s["steps"]
        d["distance_m"] += s["distance_m"]
        d["calories"] += s["calories"]
        d["heart_rate"].append(s["heart_rate"])
    out = []
    for day in sorted(days):
        d = days[day]
        hrs = [h for h in d["heart_rate"] if h is not None]  # no reading = the device was off the wrist
        out.append({
            "date": day,
            "steps": d["steps"],
            "distance_km": units.km_from_m(d["distance_m"]),
            "calories": round(d["calories"], 1),
            "avg_heart_rate": round(sum(hrs) / len(hrs), 1) if hrs else None,
        })
    cache.put(key, out)
    return out
