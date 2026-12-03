"""The only module that writes SQL. No rules, no HTTP. Values always go in as ? parameters."""
import sqlite3

USER_COLS = "id, team_id, client_user_id, timezone, created_at"


def _row(row):
    return None if row is None else dict(row)


# Teams -------------------------------------------------------------------------------------------------------------

def team_by_key(conn: sqlite3.Connection, api_key: str):
    return _row(conn.execute("SELECT id, name, webhook_url, webhook_secret FROM teams WHERE api_key = ?", (api_key,)).fetchone())


def insert_team(conn: sqlite3.Connection, name: str, api_key: str, webhook_url: str | None = None, webhook_secret: str | None = None) -> int:
    return conn.execute(
        "INSERT INTO teams (name, api_key, webhook_url, webhook_secret) VALUES (?, ?, ?, ?)", (name, api_key, webhook_url, webhook_secret)
    ).lastrowid


# Users -------------------------------------------------------------------------------------------------------------

def insert_user(conn: sqlite3.Connection, team_id: int, client_user_id: str, tz: str) -> int:
    return conn.execute("INSERT INTO users (team_id, client_user_id, timezone) VALUES (?, ?, ?)", (team_id, client_user_id, tz)).lastrowid


def get_user(conn: sqlite3.Connection, team_id: int, user_id: int):
    """A user, only if it belongs to this team."""
    row = conn.execute(f"SELECT {USER_COLS} FROM users WHERE id = ? AND team_id = ?", (user_id, team_id)).fetchone()
    return _row(row)


def user_by_client_id(conn: sqlite3.Connection, team_id: int, client_user_id: str):
    return _row(conn.execute(f"SELECT {USER_COLS} FROM users WHERE team_id = ? AND client_user_id = ?", (team_id, client_user_id)).fetchone())


def users_after(conn: sqlite3.Connection, team_id: int, after_id: int, limit: int) -> list[dict]:
    """Up to `limit` users of the team with id > after_id, oldest first (keyset pagination)."""
    rows = conn.execute(f"SELECT {USER_COLS} FROM users WHERE team_id = ? AND id > ? ORDER BY id LIMIT ?", (team_id, after_id, limit)).fetchall()
    return [dict(r) for r in rows]


# Connections -------------------------------------------------------------------------------------------------------

def insert_connection(conn: sqlite3.Connection, user_id: int, provider: str, access_token: str, refresh_token: str) -> int:
    return conn.execute(
        "INSERT INTO connections (user_id, provider, access_token, refresh_token) VALUES (?, ?, ?, ?)",
        (user_id, provider, access_token, refresh_token),
    ).lastrowid


def get_connection(conn: sqlite3.Connection, user_id: int, provider: str):
    return _row(conn.execute("SELECT * FROM connections WHERE user_id = ? AND provider = ?", (user_id, provider)).fetchone())


def connections_for_user(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    return [dict(r) for r in conn.execute("SELECT provider, status, last_synced FROM connections WHERE user_id = ? ORDER BY provider", (user_id,))]


def save_tokens(conn: sqlite3.Connection, connection_id: int, access_token: str, refresh_token: str) -> None:
    conn.execute("UPDATE connections SET access_token = ?, refresh_token = ? WHERE id = ?", (access_token, refresh_token, connection_id))


def set_connection_status(conn: sqlite3.Connection, connection_id: int, status: str, last_synced: str | None = None) -> None:
    if last_synced is None:
        conn.execute("UPDATE connections SET status = ? WHERE id = ?", (status, connection_id))
    else:
        conn.execute("UPDATE connections SET status = ?, last_synced = ? WHERE id = ?", (status, last_synced, connection_id))


# Samples -----------------------------------------------------------------------------------------------------------

def upsert_samples(conn: sqlite3.Connection, user_id: int, provider: str, samples: list[dict]) -> int:
    """Insert samples, replacing any with the same (user, provider, ts). Returns how many were written."""
    conn.executemany(
        "INSERT OR REPLACE INTO samples (user_id, provider, ts, steps, distance_m, calories, heart_rate) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [(user_id, provider, s["ts"], s["steps"], s["distance_m"], s["calories"], s["heart_rate"]) for s in samples],
    )
    return len(samples)


def samples_for_user(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    rows = conn.execute("SELECT ts, steps, distance_m, calories, heart_rate FROM samples WHERE user_id = ? ORDER BY ts", (user_id,)).fetchall()
    return [dict(r) for r in rows]
