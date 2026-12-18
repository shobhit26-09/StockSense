"""Pull one NSE bhavcopy session into the cache, for the daily refresh.

Usage: python3 scripts/bhavcopy-daily.py [--date 2026-12-17] [--force]
With no --date it walks back from today to the most recent session that NSE serves,
so a failed evening run can simply be repeated.
"""
import argparse
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from bhavcopy_lib import fetch_day, weekdays  # noqa: E402

CACHE = os.path.join("data", "bhavcopy")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", default=None, help="session to fetch, YYYY-MM-DD")
    parser.add_argument("--force", action="store_true", help="re-download even if cached")
    parser.add_argument("--lookback", type=int, default=10, help="weekdays to walk back when no --date")
    args = parser.parse_args()
    os.makedirs(CACHE, exist_ok=True)
    if args.date:
        day = dt.date.fromisoformat(args.date)
        ok = fetch_day(CACHE, day, force=args.force)
        print(f"{day}: {'cached' if ok else 'not available'}")
        raise SystemExit(0 if ok else 1)
    today = dt.date.today()
    days = list(weekdays(today - dt.timedelta(days=args.lookback * 2), today))[-args.lookback:]
    for day in reversed(days):
        if fetch_day(CACHE, day, force=args.force):
            print(f"{day}: cached")
            return
    print("no session file found in the lookback window")


if __name__ == "__main__":
    main()
