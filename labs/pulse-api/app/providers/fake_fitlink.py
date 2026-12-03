"""An in-process stand-in for the Fitlink wearable API, so the lab runs offline.

It behaves like the real thing in the ways that matter for support: access tokens expire after an hour (401), a refresh
token buys a new pair, and samples come back as JSON with the units the provider uses. Nothing here is a real company's API.
"""
import itertools
import time

_counter = itertools.count(1)


class FakeFitlink:
    TOKEN_TTL = 3600

    def __init__(self, clock=time.time):
        self.clock = clock
        self._access: dict[str, tuple[str, float]] = {}  # access token -> (subject, expires at)
        self._refresh: dict[str, str] = {}  # refresh token -> subject
        self._samples: dict[str, list[dict]] = {}  # subject -> samples, as the provider sends them
        self.calls: list[str] = []

    # Test and seed helpers ---------------------------------------------------------------------------------------
    def add_subject(self, subject: str, samples: list[dict]) -> None:
        self._samples.setdefault(subject, []).extend(samples)

    def issue_tokens(self, subject: str) -> dict:
        n = next(_counter)
        access, refresh = f"fl_at_{subject}_{n}", f"fl_rt_{subject}_{n}"
        self._access[access] = (subject, self.clock() + self.TOKEN_TTL)
        self._refresh[refresh] = subject
        return {"access_token": access, "refresh_token": refresh, "expires_in": self.TOKEN_TTL}

    # The HTTP surface ---------------------------------------------------------------------------------------------
    def request(self, method: str, path: str, headers: dict | None = None, params: dict | None = None, json: dict | None = None):
        """Returns (status, body) like an HTTP call would."""
        self.calls.append(f"{method} {path}")
        headers = headers or {}
        if method == "POST" and path == "/oauth/token":
            subject = self._refresh.pop((json or {}).get("refresh_token", ""), None)
            if subject is None:
                return 400, {"error": "invalid_grant"}
            return 200, self.issue_tokens(subject)
        token = headers.get("Authorization", "").removeprefix("Bearer ")
        owner = self._access.get(token)
        if owner is None or owner[1] <= self.clock():
            return 401, {"error": "invalid_token", "error_description": "The access token expired or is invalid"}
        if method == "GET" and path == "/v2/samples":
            since = (params or {}).get("since", "")
            return 200, {"samples": [s for s in self._samples.get(owner[0], []) if s["timestamp"] > since]}
        return 404, {"error": "not_found"}
