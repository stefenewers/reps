"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import json

from app import webhooks
from conftest import KESTREL, SECRETS


def test_signatures_verify_over_the_raw_body_with_non_ascii_names(client, make_invoice, pay, deliveries):
    pay(make_invoice(headers=KESTREL, name="Mareike Grünwald")["id"], headers=KESTREL)
    sent = deliveries[-1]
    assert json.loads(sent["body"])["data"]["object"]["billing"]["name"] == "Mareike Grünwald"
    t = json.loads(sent["body"])["created"]
    assert webhooks.verify(SECRETS["pk_test_kestrel"], sent["headers"]["Ledger-Signature"], sent["body"], now=t)


def test_ascii_payloads_still_verify(client, make_invoice, pay, deliveries):
    pay(make_invoice(headers=KESTREL, name="Studio Okonkwo")["id"], headers=KESTREL)
    sent = deliveries[-1]
    assert webhooks.verify(SECRETS["pk_test_kestrel"], sent["headers"]["Ledger-Signature"], sent["body"], now=json.loads(sent["body"])["created"])
