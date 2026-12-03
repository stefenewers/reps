"""Run every due job once, then exit:  python -m app.workers.run_once

Uses dispatch.db and the lab clock saved in it, so it sees the same world as a running server. Same as
POST /v1/admin/jobs/run. Expired slot holds are released first, as the scheduled sweep does in production.
"""
import json

from app.core import clock, logs
from app.store import db
from app.workers import queue


def run(conn) -> dict:
    clock.load(conn)
    queue.enqueue(conn, "expire_holds", {})
    summary = queue.run_pending(conn)
    conn.commit()
    return summary


def main() -> None:
    logs.setup()
    conn = db.connect()
    try:
        print(json.dumps(run(conn)))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
