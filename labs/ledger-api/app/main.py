"""HTTP layer: routes, API-key auth, request ids and logging, and error -> status code translation."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import billing, ids, payments, repository, subscriptions, webhooks
from app.db import get_conn
from app.errors import BadRequest, Conflict, NotFound, PaymentFailed, ProcessorError, Unauthorized
from app.processor import client as tessera

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s", datefmt="%Y-%m-%d %H:%M:%S")
log = logging.getLogger("ledger.http")


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.seed import seed_if_empty  # demo data for the running server (the tests turn this off)

    seed_if_empty()
    yield


app = FastAPI(title="Ledger API (Reps lab, synthetic)", lifespan=lifespan)


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    tax_rate_bps: int = Field(default=0, ge=0, le=5000)
    card: str = "tok_visa"


class LineIn(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    quantity: int = Field(default=1, ge=1)
    unit_amount: int  # cents; negative for a credit


class InvoiceIn(BaseModel):
    customer: str
    lines: list[LineIn] = Field(min_length=1)
    discount_bps: int = Field(default=0, ge=0, le=10_000)
    memo: str | None = None


class PaymentIn(BaseModel):
    invoice: str
    currency: str | None = None  # defaults to the invoice's currency
    source: str | None = None  # defaults to the customer's card on file


class RefundIn(BaseModel):
    payment: str
    amount: int | None = Field(default=None, gt=0)  # cents; omit to refund everything still refundable
    reason: str = "requested_by_customer"


class SubscriptionIn(BaseModel):
    customer: str
    plan: str
    period_start: str


class PlanChangeIn(BaseModel):
    plan: str
    proration_date: str | None = None  # when the change happens; defaults to now


def current_merchant(x_api_key: str | None = Header(default=None), conn=Depends(get_conn)) -> dict:
    merchant = repository.merchant_by_key(conn, x_api_key) if x_api_key else None
    if merchant is None:
        raise Unauthorized("missing or unknown x-api-key")
    return merchant


@app.middleware("http")
async def request_id_and_log(request: Request, call_next):
    """Every request gets an id (or keeps the caller's X-Request-ID); one log line per request; the id is echoed back."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:8]
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("rid=%s %s %s -> unhandled error", request_id, request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": "internal error", "request_id": request_id})
    ms = (time.perf_counter() - start) * 1000
    log.info("rid=%s %s %s -> %s (%.1f ms)", request_id, request.method, request.url.path, response.status_code, ms)
    response.headers["X-Request-ID"] = request_id
    return response


def _error(status: int):
    async def handler(request: Request, exc: Exception):
        return JSONResponse(status_code=status, content={"detail": str(exc)})

    return handler


for exc, status in [(NotFound, 404), (BadRequest, 400), (Unauthorized, 401), (PaymentFailed, 402), (Conflict, 409), (ProcessorError, 502)]:
    app.add_exception_handler(exc, _error(status))


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/v1/customers", status_code=201)
def create_customer(body: CustomerIn, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.create_customer(conn, merchant, body.name, body.email, body.tax_rate_bps, body.card)


@app.get("/v1/customers/{customer_id}")
def read_customer(customer_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.get_customer(conn, merchant, customer_id)


@app.post("/v1/invoices", status_code=201)
def create_invoice(body: InvoiceIn, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    lines = [line.model_dump() for line in body.lines]
    return billing.create_invoice(conn, merchant, body.customer, lines, body.discount_bps, body.memo)


@app.get("/v1/invoices")
def list_invoices(status: str | None = None, customer: str | None = None, limit: int = 25, cursor: str | None = None,
                  merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.list_invoices(conn, merchant, status, customer, limit, cursor)


@app.get("/v1/invoices/{invoice_id}")
def read_invoice(invoice_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.get_invoice(conn, merchant, invoice_id)


@app.post("/v1/invoices/{invoice_id}/finalize")
def finalize_invoice(invoice_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.finalize(conn, merchant, invoice_id)


@app.post("/v1/invoices/{invoice_id}/void")
def void_invoice(invoice_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return billing.void(conn, merchant, invoice_id)


@app.post("/v1/payments")
def create_payment(body: PaymentIn, idempotency_key: str | None = Header(default=None), merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return payments.create_payment(conn, merchant, idempotency_key, body.invoice, body.currency, body.source)


@app.get("/v1/payments/{payment_id}")
def read_payment(payment_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return payments.get_payment(conn, merchant, payment_id)


@app.post("/v1/refunds")
def create_refund(body: RefundIn, idempotency_key: str | None = Header(default=None), merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return payments.create_refund(conn, merchant, idempotency_key, body.payment, body.amount, body.reason)


@app.post("/v1/subscriptions", status_code=201)
def create_subscription(body: SubscriptionIn, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return subscriptions.create_subscription(conn, merchant, body.customer, body.plan, body.period_start)


@app.get("/v1/subscriptions/{sub_id}")
def read_subscription(sub_id: str, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return subscriptions.get_subscription(conn, merchant, sub_id)


@app.post("/v1/subscriptions/{sub_id}/change_plan")
def change_plan(sub_id: str, body: PlanChangeIn, merchant=Depends(current_merchant), conn=Depends(get_conn)):
    return subscriptions.change_plan(conn, merchant, sub_id, body.plan, body.proration_date)


@app.get("/v1/webhooks/outbox")
def outbox(merchant=Depends(current_merchant)):
    """What this merchant would have received (the lab has no network)."""
    return {"deliveries": [d for d in webhooks.OUTBOX if d["url"] == merchant["webhook_url"]][-50:]}


@app.get("/v1/processor/charges")
def processor_charges(merchant=Depends(current_merchant)):
    """Tessera's own record of this merchant's charges: what the cardholder's bank statement shows."""
    return {"charges": tessera.get_transport().charges_for(ids.fmt("acct", merchant["id"]))}
