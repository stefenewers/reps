"""Settings from the environment, with defaults that suit the lab. Read on every call, so tests can change the env."""
import os
from dataclasses import dataclass
from pathlib import Path

LAB_DIR = Path(__file__).resolve().parents[2]
TRUE = {"1", "true", "yes", "on"}


def env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    return default if raw in (None, "") else int(raw)


def env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    return default if raw in (None, "") else raw.strip().lower() in TRUE


@dataclass(frozen=True)
class Settings:
    db_path: Path
    seed: bool
    admin_key: str
    lab_now: str  # where the lab clock starts (see app/core/clock.py)
    cache_ttl_seconds: int
    hold_minutes: int
    max_stops_per_driver: int
    retry_base_seconds: int
    job_max_attempts: int
    free_cancel_hours: int


def get_settings() -> Settings:
    return Settings(
        db_path=Path(os.environ.get("DISPATCH_DB", LAB_DIR / "dispatch.db")),
        seed=env_bool("DISPATCH_SEED", True),
        admin_key=os.environ.get("DISPATCH_ADMIN_KEY", "adm_test_local"),
        lab_now=os.environ.get("DISPATCH_LAB_NOW", "2026-12-03T15:00:00Z"),
        cache_ttl_seconds=env_int("DISPATCH_CACHE_TTL_SECONDS", 60),
        hold_minutes=env_int("DISPATCH_HOLD_MINUTES", 15),
        max_stops_per_driver=env_int("DISPATCH_MAX_STOPS", 8),
        retry_base_seconds=env_int("DISPATCH_RETRY_BASE_SECONDS", 30),
        job_max_attempts=env_int("DISPATCH_JOB_MAX_ATTEMPTS", 5),
        free_cancel_hours=env_int("DISPATCH_FREE_CANCEL_HOURS", 2),
    )
