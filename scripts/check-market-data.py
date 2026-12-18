"""Validate the generated market-data files before a scheduled refresh commits them.

Usage: python3 scripts/check-market-data.py [--expect-asof YYYY-MM-DD]
Exits non-zero, with a reason, when a file is missing, unparseable, older than the
newest cached session, or obviously partial. A scheduled job must never commit a
file this script rejects.
"""
import argparse
import datetime as dt
import json
import os
import sys

SCREENER = os.path.join("public", "data", "screener.json")
SECTORS = os.path.join("public", "data", "sectors.json")
CACHE = os.path.join("data", "bhavcopy")
MIN_SCREENER_ROWS = 500
MIN_SECTOR_COUNT = 15


def fail(message):
    print(f"::error::{message}" if os.environ.get("GITHUB_ACTIONS") else message)
    raise SystemExit(1)


def load(path):
    if not os.path.exists(path):
        fail(f"{path} is missing")
    if os.path.getsize(path) < 1000:
        fail(f"{path} is only {os.path.getsize(path)} bytes")
    try:
        with open(path) as handle:
            return json.load(handle)
    except ValueError as error:
        fail(f"{path} is not valid JSON: {error}")


def newest_cached_session():
    days = []
    if os.path.isdir(CACHE):
        for name in os.listdir(CACHE):
            if name.endswith(".csv"):
                try:
                    days.append(dt.date.fromisoformat(name[:-4]))
                except ValueError:
                    continue
    return max(days) if days else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--expect-asof", default=None)
    args = parser.parse_args()
    expected = args.expect_asof or (newest_cached_session() or "")
    expected = str(expected)

    screener = load(SCREENER)
    if screener.get("asOf") != expected:
        fail(f"screener asOf is {screener.get('asOf')}, expected {expected}")
    rows = screener.get("rows") or []
    if len(rows) < MIN_SCREENER_ROWS:
        fail(f"screener has {len(rows)} rows, fewer than {MIN_SCREENER_ROWS}")
    if any(not isinstance(row.get("p"), (int, float)) or row["p"] <= 0 for row in rows):
        fail("screener has a row without a positive price")

    sectors = load(SECTORS)
    if sectors.get("asOf") != expected:
        fail(f"sectors asOf is {sectors.get('asOf')}, expected {expected}")
    if len(sectors.get("sectors") or []) < MIN_SECTOR_COUNT:
        fail(f"sectors has {len(sectors.get('sectors') or [])} sectors, fewer than {MIN_SECTOR_COUNT}")

    print(f"market data ok for {expected}: {len(rows)} screener rows, {len(sectors['sectors'])} sectors")


if __name__ == "__main__":
    main()
