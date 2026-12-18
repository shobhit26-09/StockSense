"""One-time backfill of NSE bhavcopy sessions into a local cache.

Usage: python3 scripts/bhavcopy-backfill.py [--sessions 140] [--end 2026-12-17]
Writes data/bhavcopy/<YYYY-MM-DD>.csv. Safe to re-run: sessions already in the
cache are skipped, so an interrupted run continues where it stopped.
"""
import argparse
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from bhavcopy_lib import fetch_day, weekdays, cached_days  # noqa: E402

CACHE = os.path.join("data", "bhavcopy")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sessions", type=int, default=140, help="weekdays to walk back over")
    parser.add_argument("--end", default=None, help="last day, YYYY-MM-DD (default: today)")
    args = parser.parse_args()
    end = dt.date.fromisoformat(args.end) if args.end else dt.date.today()
    os.makedirs(CACHE, exist_ok=True)
    wanted = list(weekdays(end - dt.timedelta(days=int(args.sessions * 1.45)), end))[-args.sessions:]
    have = set(cached_days(CACHE))
    fetched = missed = 0
    for day in wanted:
        if day in have:
            continue
        if fetch_day(CACHE, day):
            fetched += 1
        else:
            missed += 1
    print(f"cached sessions: {len(cached_days(CACHE))} (fetched {fetched}, no file {missed})")


if __name__ == "__main__":
    main()
