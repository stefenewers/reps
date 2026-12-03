"""Client for the Fitlink provider: fetches samples, refreshes expired tokens, and normalizes units."""
import logging

from app import units
from app.errors import ProviderError

log = logging.getLogger("pulse.fitlink")

_transport = None


def set_transport(transport) -> None:
    """The object that answers HTTP-like calls: the in-process FakeFitlink here, a real HTTP client in production."""
    global _transport
    _transport = transport


def get_transport():
    return _transport


class FitlinkClient:
    def __init__(self, access_token: str, refresh_token: str, on_refresh, transport=None):
        self.access_token = access_token
        self.refresh_token = refresh_token
        self.on_refresh = on_refresh  # called with (access_token, refresh_token) so the caller can save them
        self.transport = transport or get_transport()

    def _get(self, path: str, params: dict) -> dict:
        status, body = self.transport.request("GET", path, headers={"Authorization": f"Bearer {self.access_token}"}, params=params)
        if status == 401:
            log.info("fitlink 401 on %s: refreshing the access token", path)
            tokens = self._refresh()
            self.access_token = tokens["access_token"]
            status, body = self.transport.request("GET", path, headers={"Authorization": f"Bearer {self.access_token}"}, params=params)
        if status == 401:
            raise ProviderError("fitlink rejected our tokens after a refresh", auth=True)
        if status >= 400:
            raise ProviderError(f"fitlink returned {status}: {body}")
        return body

    def _refresh(self) -> dict:
        status, body = self.transport.request("POST", "/oauth/token", json={"grant_type": "refresh_token", "refresh_token": self.refresh_token})
        if status != 200:
            raise ProviderError(f"fitlink token refresh failed: {status} {body}", auth=True)
        self.refresh_token = body["refresh_token"]
        self.on_refresh(body["access_token"], body["refresh_token"])
        log.info("fitlink token refreshed")
        return body

    def samples_since(self, since: str) -> list[dict]:
        """Samples after `since` (a UTC timestamp), normalized: UTC `ts`, distance in metres."""
        body = self._get("/v2/samples", {"since": since})
        return [normalize(raw) for raw in body["samples"]]


def normalize(raw: dict) -> dict:
    """One Fitlink sample -> our storage shape. Fitlink reports distance as {"value": ..., "unit": "m" | "km" | "mi"}."""
    return {
        "ts": raw["timestamp"],
        "steps": int(raw["steps"]),
        "distance_m": units.m_from_provider(raw["distance"]["value"], raw["distance"]["unit"]),
        "calories": float(raw["calories"]),
        "heart_rate": raw.get("heart_rate"),
    }
