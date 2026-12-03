"""Domain errors. The service raises these; app/main.py turns each into a status code."""


class NotFound(Exception):
    """404: the thing does not exist (or belongs to another team)."""


class BadRequest(Exception):
    """400: the request is well-formed JSON but asks for something invalid (e.g. end before start)."""


class Unauthorized(Exception):
    """401: missing or unknown API key."""


class Conflict(Exception):
    """409: the request clashes with the current state (e.g. already connected)."""


class ProviderError(Exception):
    """502: the wearable provider failed us. `auth` is True when the provider rejected our tokens."""

    def __init__(self, message: str, auth: bool = False):
        super().__init__(message)
        self.auth = auth
