"""The only module that writes SQL. No rules, no HTTP. Values always go in as ? parameters."""
import sqlite3

INVOICE_COLS = "id, merchant_id, customer_id, currency, status, tax_rate_bps, discount_bps, memo, created_at"
PAYMENT_COLS = "id, merchant_id, invoice_id, customer_id, amount, currency, status, charge_id, failure_code, created_at"


def _row(row):
    return None if row is None else dict(row)


# Merchants, customers, plans ---------------------------------------------------------------------------------------

def merchant_by_key(conn: sqlite3.Connection, api_key: str):
    sql = "SELECT id, name, currency, timezone, webhook_url, webhook_secret FROM merchants WHERE api_key = ?"
    return _row(conn.execute(sql, (api_key,)).fetchone())


def insert_merchant(conn, name: str, api_key: str, currency: str, tz: str, webhook_url: str | None, secret: str) -> int:
    return conn.execute(
        "INSERT INTO merchants (name, api_key, currency, timezone, webhook_url, webhook_secret) VALUES (?, ?, ?, ?, ?, ?)",
        (name, api_key, currency, tz, webhook_url, secret),
    ).lastrowid


def insert_customer(conn, merchant_id: int, name: str, email: str, tax_rate_bps: int, card: str) -> int:
    return conn.execute(
        "INSERT INTO customers (merchant_id, name, email, tax_rate_bps, card) VALUES (?, ?, ?, ?, ?)",
        (merchant_id, name, email, tax_rate_bps, card),
    ).lastrowid


def get_customer(conn, merchant_id: int, customer_id: int):
    """A customer, only if it belongs to this merchant."""
    sql = "SELECT id, merchant_id, name, email, tax_rate_bps, card FROM customers WHERE id = ? AND merchant_id = ?"
    return _row(conn.execute(sql, (customer_id, merchant_id)).fetchone())


def insert_plan(conn, merchant_id: int, code: str, name: str, amount: int) -> int:
    return conn.execute("INSERT INTO plans (merchant_id, code, name, amount) VALUES (?, ?, ?, ?)", (merchant_id, code, name, amount)).lastrowid


def plan_by_code(conn, merchant_id: int, code: str):
    return _row(conn.execute("SELECT * FROM plans WHERE merchant_id = ? AND code = ?", (merchant_id, code)).fetchone())


def get_plan(conn, plan_id: int):
    return _row(conn.execute("SELECT * FROM plans WHERE id = ?", (plan_id,)).fetchone())


# Subscriptions -----------------------------------------------------------------------------------------------------

def insert_subscription(conn, merchant_id: int, customer_id: int, plan_id: int, start: str, end: str) -> int:
    return conn.execute(
        "INSERT INTO subscriptions (merchant_id, customer_id, plan_id, period_start, period_end) VALUES (?, ?, ?, ?, ?)",
        (merchant_id, customer_id, plan_id, start, end),
    ).lastrowid


def get_subscription(conn, merchant_id: int, sub_id: int):
    return _row(conn.execute("SELECT * FROM subscriptions WHERE id = ? AND merchant_id = ?", (sub_id, merchant_id)).fetchone())


def set_subscription_plan(conn, sub_id: int, plan_id: int) -> None:
    conn.execute("UPDATE subscriptions SET plan_id = ? WHERE id = ?", (plan_id, sub_id))


# Invoices ----------------------------------------------------------------------------------------------------------

def insert_invoice(conn, merchant_id, customer_id, currency, tax_rate_bps, discount_bps, memo, created_at) -> int:
    return conn.execute(
        "INSERT INTO invoices (merchant_id, customer_id, currency, tax_rate_bps, discount_bps, memo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (merchant_id, customer_id, currency, tax_rate_bps, discount_bps, memo, created_at),
    ).lastrowid


def insert_line(conn, invoice_id: int, description: str, quantity: int, unit_amount: int) -> None:
    conn.execute(
        "INSERT INTO invoice_lines (invoice_id, description, quantity, unit_amount) VALUES (?, ?, ?, ?)",
        (invoice_id, description, quantity, unit_amount),
    )


def get_invoice(conn, merchant_id: int, invoice_id: int):
    """An invoice, only if it belongs to this merchant."""
    sql = f"SELECT {INVOICE_COLS} FROM invoices WHERE id = ? AND merchant_id = ?"
    return _row(conn.execute(sql, (invoice_id, merchant_id)).fetchone())


def invoice_lines(conn, invoice_id: int) -> list[dict]:
    rows = conn.execute("SELECT description, quantity, unit_amount FROM invoice_lines WHERE invoice_id = ? ORDER BY id", (invoice_id,))
    return [dict(r) for r in rows]


def set_invoice_status(conn, invoice_id: int, status: str) -> None:
    conn.execute("UPDATE invoices SET status = ? WHERE id = ?", (status, invoice_id))


def invoices_page(conn, merchant_id: int, status: str | None, customer_id: int | None, before, limit: int) -> list[dict]:
    """Up to `limit` of the merchant's invoices, newest first, after the cursor position `before` = (created_at, id)."""
    sql, args = f"SELECT {INVOICE_COLS} FROM invoices WHERE merchant_id = ?", [merchant_id]
    if status:
        sql += " AND status = ?"
        args.append(status)
    if customer_id:
        sql += " AND customer_id = ?"
        args.append(customer_id)
    if before:
        sql += " AND (created_at < ? OR (created_at = ? AND id < ?))"
        args += [before[0], before[0], before[1]]
    sql += " ORDER BY created_at DESC, id DESC LIMIT ?"
    return [dict(r) for r in conn.execute(sql, (*args, limit))]


# Payments and refunds ----------------------------------------------------------------------------------------------

def insert_payment(conn, merchant_id, invoice_id, customer_id, amount: int, currency: str, created_at: str) -> int:
    return conn.execute(
        "INSERT INTO payments (merchant_id, invoice_id, customer_id, amount, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (merchant_id, invoice_id, customer_id, amount, currency, created_at),
    ).lastrowid


def finish_payment(conn, payment_id: int, status: str, charge_id: str | None, failure_code: str | None) -> None:
    conn.execute("UPDATE payments SET status = ?, charge_id = ?, failure_code = ? WHERE id = ?", (status, charge_id, failure_code, payment_id))


def get_payment(conn, merchant_id: int, payment_id: int):
    sql = f"SELECT {PAYMENT_COLS} FROM payments WHERE id = ? AND merchant_id = ?"
    return _row(conn.execute(sql, (payment_id, merchant_id)).fetchone())


def paid_total(conn, invoice_id: int) -> int:
    sql = "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE invoice_id = ? AND status = 'succeeded'"
    return conn.execute(sql, (invoice_id,)).fetchone()[0]


def insert_refund(conn, payment_id: int, amount: int, reason: str, created_at: str) -> int:
    return conn.execute(
        "INSERT INTO refunds (payment_id, amount, reason, created_at) VALUES (?, ?, ?, ?)", (payment_id, amount, reason, created_at)
    ).lastrowid


def set_refund_processor_id(conn, refund_id: int, processor_id: str) -> None:
    conn.execute("UPDATE refunds SET processor_id = ? WHERE id = ?", (processor_id, refund_id))


def refunded_total(conn, payment_id: int) -> int:
    return conn.execute("SELECT COALESCE(SUM(amount), 0) FROM refunds WHERE payment_id = ?", (payment_id,)).fetchone()[0]


# Idempotency keys --------------------------------------------------------------------------------------------------

def get_idempotent(conn, merchant_id: int, key: str):
    sql = "SELECT response FROM idempotency_keys WHERE merchant_id = ? AND key = ?"
    return _row(conn.execute(sql, (merchant_id, key)).fetchone())


def insert_idempotent(conn, merchant_id: int, key: str, response: str, created_at: str) -> None:
    conn.execute(
        "INSERT INTO idempotency_keys (merchant_id, key, response, created_at) VALUES (?, ?, ?, ?)", (merchant_id, key, response, created_at)
    )
