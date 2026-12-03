"""Logging setup: one format everywhere, so server lines and worker lines read the same way."""
import logging

FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"
DATEFMT = "%Y-%m-%d %H:%M:%S"


def setup(level: int = logging.INFO) -> None:
    logging.basicConfig(level=level, format=FORMAT, datefmt=DATEFMT)


def get(name: str) -> logging.Logger:
    """get("orders") -> the "dispatch.orders" logger."""
    return logging.getLogger(f"dispatch.{name}")
