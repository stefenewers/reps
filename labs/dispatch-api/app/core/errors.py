"""Domain errors. The domain raises these; app/main.py turns each into a status code."""


class NotFound(Exception):
    """404: the thing does not exist (or belongs to another tenant)."""


class BadRequest(Exception):
    """400: the request asks for something invalid."""


class Unauthorized(Exception):
    """401: missing or unknown key."""


class Conflict(Exception):
    """409: the request clashes with the current state (slot full, wrong status, ...)."""


class RetryLater(Exception):
    """Raised by a background job that should be tried again later (see app/workers/queue.py)."""
