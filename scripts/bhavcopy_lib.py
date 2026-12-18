"""NSE end-of-day bhavcopy: download, cache and corporate-action adjustment.

One CSV per trading day from NSE's public archive:
https://archives.nseindia.com/products/content/sec_bhavdata_full_DDMMYYYY.csv
No key, no login. Each file lists every EQ symbol with its close, previous close,
turnover and delivery figures for that session.
"""
import csv
import datetime as dt
import http.cookiejar
import json
import os
import urllib.parse
import urllib.request

URL = "https://archives.nseindia.com/products/content/sec_bhavdata_full_%s.csv"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
MIN_BYTES = 50_000  # a real session file is ~300-400 KB; holidays answer with a small error page


def day_path(cache_dir, day):
    return os.path.join(cache_dir, f"{day.isoformat()}.csv")


def fetch_day(cache_dir, day, force=False):
    """Download one session. True when a usable file sits in the cache afterwards."""
    path = day_path(cache_dir, day)
    if not force and os.path.exists(path) and os.path.getsize(path) >= MIN_BYTES:
        return True
    req = urllib.request.Request(URL % day.strftime("%d%m%Y"), headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            body = response.read()
    except Exception as error:
        print(f"{day}: not served ({error})")
        return False
    if len(body) < MIN_BYTES:
        print(f"{day}: no session file")
        return False
    tmp = path + ".part"
    with open(tmp, "wb") as handle:
        handle.write(body)
    os.replace(tmp, path)
    return True


def weekdays(start, end):
    day = start
    while day <= end:
        if day.weekday() < 5:
            yield day
        day += dt.timedelta(days=1)


def cached_days(cache_dir):
    """Sessions present in the cache, oldest first."""
    days = []
    for name in os.listdir(cache_dir):
        if not name.endswith(".csv"):
            continue
        try:
            days.append(dt.date.fromisoformat(name[:-4]))
        except ValueError:
            continue
    return sorted(days)


def read_day(path):
    """{symbol: {"close": float, "prev": float, "turnover": float}} for EQ rows.

    turnover is in lakhs of rupees, as the file reports it.
    """
    out = {}
    with open(path, newline="") as handle:
        reader = csv.reader(handle)
        header = [column.strip() for column in next(reader)]
        at = {name: index for index, name in enumerate(header)}
        for row in reader:
            if len(row) < len(header) or row[at["SERIES"]].strip() != "EQ":
                continue
            try:
                out[row[at["SYMBOL"]].strip()] = {
                    "close": float(row[at["CLOSE_PRICE"]]),
                    "prev": float(row[at["PREV_CLOSE"]]),
                    "turnover": float(row[at["TURNOVER_LACS"]]),
                }
            except ValueError:
                continue
    return out


def load_series(cache_dir, symbols=None):
    """{symbol: [(day, close, prev, turnover), ...]} oldest first, from the cache."""
    series = {}
    for day in cached_days(cache_dir):
        for symbol, row in read_day(day_path(cache_dir, day)).items():
            if symbols is not None and symbol not in symbols:
                continue
            series.setdefault(symbol, []).append((day, row["close"], row["prev"], row["turnover"]))
    return series


def candidate_actions(points, threshold=0.08):
    """Sessions where the exchange's printed previous close differs from the prior
    close by more than `threshold`, i.e. where a corporate action may have gone ex.

    Bhavcopy alone cannot tell a split from a violent session, so these are only
    candidates: confirm each one against a published action list before adjusting.
    Returns {day: printed_prev / prior_close}.
    """
    out = {}
    for index in range(1, len(points)):
        prior_close = points[index - 1][1]
        printed_prev = points[index][2]
        if prior_close > 0 and printed_prev > 0:
            ratio = printed_prev / prior_close
            if abs(ratio - 1) > threshold:
                out[points[index][0]] = ratio
    return out
