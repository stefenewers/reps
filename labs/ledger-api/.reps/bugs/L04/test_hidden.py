"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""


def test_tax_is_charged_after_the_discount(make_invoice):
    inv = make_invoice(lines=[(1, 99000)], tax_rate_bps=725, discount_bps=2000)
    assert (inv["subtotal"], inv["discount"], inv["tax"], inv["total"]) == (99000, 19800, 5742, 84942)


def test_discount_and_tax_on_several_lines(make_invoice):
    inv = make_invoice(lines=[(3, 2000), (1, 4000)], tax_rate_bps=1000, discount_bps=1000)
    assert (inv["subtotal"], inv["discount"], inv["tax"], inv["total"]) == (10000, 1000, 900, 9900)
