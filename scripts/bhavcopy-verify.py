"""Prove the corporate-action adjustment before anything trusts it.

For each symbol it finds the sessions where the exchange's printed previous close
differs from the prior session's close, confirms those against an independent adjusted
series, then checks that the adjusted series reproduces the exchange's own day change
on the ex-date. A symbol without a confirmed action is reported as such.

Usage: python3 scripts/bhavcopy-verify.py TRIVENI INDIAGLYCO CCAVENUE
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from bhavcopy_lib import (  # noqa: E402
    adjusted_closes, candidate_actions, confirm_actions, load_series, reference_factors,
)

CACHE = os.path.join("data", "bhavcopy")


def main():
    symbols = sys.argv[1:]
    if not symbols:
        raise SystemExit("usage: bhavcopy-verify.py SYMBOL [SYMBOL ...]")
    series = load_series(CACHE, set(symbols))
    failures = 0
    for symbol in symbols:
        points = series.get(symbol) or []
        if not points:
            print(f"{symbol}: not in the cache")
            failures += 1
            continue
        candidates = candidate_actions(points)
        factors = reference_factors(symbol, points[0][0], points[-1][0])
        actions = confirm_actions(candidates, factors)
        adjusted = dict(adjusted_closes(points, actions))
        if not actions:
            print(f"{symbol}: no confirmed corporate action in the window "
                  f"({len(candidates)} candidate sessions)")
            failures += 1
            continue
        for ex_day in sorted(actions):
            index = next(i for i, point in enumerate(points) if point[0] == ex_day)
            prior_day, prior_close = points[index - 1][0], points[index - 1][1]
            close, printed_prev = points[index][1], points[index][2]
            raw_move = (close / prior_close - 1) * 100
            exchange_move = (close / printed_prev - 1) * 100
            adjusted_move = (adjusted[ex_day] / adjusted[prior_day] - 1) * 100
            ok = abs(adjusted_move - exchange_move) < 0.01 and abs(adjusted[prior_day] - printed_prev) < 0.01
            failures += 0 if ok else 1
            print(f"{symbol} ex {ex_day}: prior close {prior_close:.2f} -> printed prev {printed_prev:.2f} "
                  f"(ratio {printed_prev / prior_close:.4f})")
            print(f"  raw move {raw_move:+.2f}% | exchange's own move {exchange_move:+.2f}% | "
                  f"adjusted move {adjusted_move:+.2f}% | adjusted prior close {adjusted[prior_day]:.2f} "
                  f"-> {'PASS' if ok else 'FAIL'}")
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    main()
