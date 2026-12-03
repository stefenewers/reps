"""A small job queue in the database, processed in-process.

Code that wants something done later calls enqueue(). Nothing runs on its own: POST /v1/admin/jobs/run or
`python -m app.workers.run_once` runs every job that is due, once, so the lab is deterministic.

A job that raises is retried with exponential backoff (DISPATCH_RETRY_BASE_SECONDS, doubled each attempt: 30s, 60s,
120s, 240s by default) until DISPATCH_JOB_MAX_ATTEMPTS, then it is marked dead and stays in the table for a human.
"""
import json
from datetime import timedelta

from app.core import clock, logs
from app.core.config import get_settings
from app.store import jobs as store

log = logs.get("worker")
MAX_PASSES = 50  # a run keeps going while jobs are due (a job can enqueue another)


def enqueue(conn, kind: str, payload: dict, delay_seconds: int = 0) -> int:
    run_after = clock.iso(clock.now() + timedelta(seconds=delay_seconds))
    job_id = store.insert(conn, kind, payload, run_after, clock.now_iso())
    log.debug("job %s %s queued run_after=%s", job_id, kind, run_after)
    return job_id


def backoff_seconds(attempt: int) -> int:
    """Delay before the next try, after `attempt` failed tries."""
    return get_settings().retry_base_seconds * 2 ** (attempt - 1)


def run_pending(conn, limit: int = 100) -> dict:
    """Run every due job. Returns counts for the caller to print."""
    from app.workers.handlers import HANDLERS

    summary = {"ran": 0, "done": 0, "retrying": 0, "dead": 0}
    for _ in range(MAX_PASSES):
        due = store.due(conn, clock.now_iso(), limit)
        if not due:
            break
        for job in due:
            summary["ran"] += 1
            summary[_run_one(conn, job, HANDLERS)] += 1
        conn.commit()
    return summary


def _run_one(conn, job: dict, handlers: dict) -> str:
    attempt = job["attempts"] + 1
    payload = json.loads(job["payload"])
    try:
        handler = handlers[job["kind"]]
        result = handler(conn, payload)
    except Exception as e:  # any failure is retried; the error text is kept on the job
        error = f"{type(e).__name__}: {e}"
        if attempt >= get_settings().job_max_attempts:
            store.bury(conn, job["id"], attempt, error, clock.now_iso())
            log.error("job %s %s gave up after %s attempts: %s", job["id"], job["kind"], attempt, error)
            return "dead"
        delay = backoff_seconds(attempt)
        store.retry(conn, job["id"], attempt, clock.iso(clock.now() + timedelta(seconds=delay)), error, clock.now_iso())
        log.warning("job %s %s attempt %s failed: %s; retrying in %ss", job["id"], job["kind"], attempt, error, delay)
        return "retrying"
    store.finish(conn, job["id"], attempt, clock.now_iso())
    log.info("job %s %s done on attempt %s: %s", job["id"], job["kind"], attempt, result)
    return "done"
