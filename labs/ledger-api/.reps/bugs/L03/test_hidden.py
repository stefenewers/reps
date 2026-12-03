"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from app import money


def test_half_a_cent_rounds_up(make_invoice):
    inv = make_invoice(lines=[(2, 1250)], tax_rate_bps=850)  # 8.5 % of 25.00 is 2.125
    assert (inv["tax"], inv["total"]) == (213, 2713)
    inv = make_invoice(lines=[(1, 3500)], tax_rate_bps=850)  # 2.975
    assert (inv["tax"], inv["total"]) == (298, 3798)


def test_bps_of_rounds_half_up_in_integers():
    assert money.bps_of(2500, 850) == 213
    assert money.bps_of(4500, 850) == 383
    assert money.bps_of(1000, 725) == 73
    assert money.bps_of(-2500, 850) == -213
    assert money.bps_of(10**15 + 2500, 850) == (10**15 + 2500) * 850 // 10_000 + 1
