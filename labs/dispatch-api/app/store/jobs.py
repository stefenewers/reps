"""The background job table. SQL only: retries and backoff are decided in app/workers/queue.py."""
import json

from app.store.db import one, rows


def insert(conn, kind: str, payload: dict, run_after: str, now: str) -> int:
    return conn.execute(
        "INSERT INTO jobs (kind, payload, run_after, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        (kind, json.dumps(payload, sort_keys=True), run_after, now, now),
    ).lastrowid


def due(conn, now: str, limit: int) -> list[dict]:
    """Pending jobs whose time has come, oldest first."""
    return rows(conn.execute(
        "SELECT * FROM jobs WHERE status = 'pending' AND run_after <= ? ORDER BY run_after, id LIMIT ?", (now, limit)
    ))


def get(conn, job_id: int) -> dict | None:
    return one(conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)))


def search(conn, status: str | None, limit: int = 200) -> list[dict]:
    if status:
        return rows(conn.execute("SELECT * FROM jobs WHERE status = ? ORDER BY id LIMIT ?", (status, limit)))
    return rows(conn.execute("SELECT * FROM jobs ORDER BY id LIMIT ?", (limit,)))


def finish(conn, job_id: int, attempts: int, now: str) -> None:
    conn.execute("UPDATE jobs SET status = 'done', attempts = ?, last_error = NULL, updated_at = ? WHERE id = ?", (attempts, now, job_id))


def retry(conn, job_id: int, attempts: int, run_after: str, error: str, now: str) -> None:
    conn.execute(
        "UPDATE jobs SET attempts = ?, run_after = ?, last_error = ?, updated_at = ? WHERE id = ?", (attempts, run_after, error, now, job_id)
    )


def bury(conn, job_id: int, attempts: int, error: str, now: str) -> None:
    conn.execute("UPDATE jobs SET status = 'dead', attempts = ?, last_error = ?, updated_at = ? WHERE id = ?", (attempts, error, now, job_id))
