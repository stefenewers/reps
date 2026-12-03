"""Domain errors. The services raise these; app/main.py turns each into a status code."""


class NotFound(Exception):
    """404: the thing does not exist (or belongs to another merchant)."""


class BadRequest(Exception):
    """400: the request is well-formed JSON but asks for something invalid (e.g. a refund larger than the payment)."""


class Unauthorized(Exception):
    """401: missing or unknown API key."""


class PaymentFailed(Exception):
    """402: the card processor declined the card."""


class Conflict(Exception):
    """409: the request clashes with the current state (e.g. paying an invoice that is already paid)."""


class ProcessorError(Exception):
    """502: the card processor failed us (an error, or no answer after every retry)."""
