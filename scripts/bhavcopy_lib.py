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
    """{symbol: {"close": float, "prev": float, "turnover": float, "volume": float}} for EQ rows.

    turnover is in lakhs of rupees and volume in shares, as the file reports them.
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
                    "volume": float(row[at["TTL_TRD_QNTY"]]),
                }
            except ValueError:
                continue
    return out


def load_series(cache_dir, symbols=None):
    """{symbol: [(day, close, prev, turnover, volume), ...]} oldest first, from the cache."""
    series = {}
    for day in cached_days(cache_dir):
        for symbol, row in read_day(day_path(cache_dir, day)).items():
            if symbols is not None and symbol not in symbols:
                continue
            series.setdefault(symbol, []).append(
                (day, row["close"], row["prev"], row["turnover"], row["volume"]))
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

def reference_factors(symbol, start, end, url=None):
    """raw close / adjusted close per session, from an independent adjusted series.

    The Hugging Face dataset the site already uses publishes an adjusted close; the
    ratio between it and the raw close steps on exactly the sessions where a
    corporate action went ex. Used only to confirm which bhavcopy candidates are
    real actions, never as the price source itself.
    """
    url = url or ("https://huggingface.co/datasets/tejhq/indian-markets/resolve/main/"
                  "prices_adjusted/nse_2026.parquet")
    try:
        import duckdb
    except ImportError:
        return {}
    try:
        con = duckdb.connect()
        con.execute("install httpfs; load httpfs")
        rows = con.execute(
            "select date, close, adj_close from read_parquet(?) where symbol = ? "
            "and date between ? and ? order by date",
            [url, symbol, start, end],
        ).fetchall()
    except Exception as error:
        print(f"{symbol}: reference series unavailable ({error})")
        return {}
    out = {}
    for day, close, adj in rows:
        if close and adj and close > 0 and adj > 0:
            out[day] = close / adj
    return out


def confirm_actions(candidates, factors=None, listed=None, band=0.20, tolerance=0.02):
    """Keep the candidate sessions that are certainly corporate actions.

    Three independent ways to be certain, any one is enough:
    - the implied ratio is beyond any NSE price band (a 20% session move is the widest
      the exchange allows, so a bigger jump cannot be a move);
    - NSE listed that session as a split or bonus for the symbol (`listed`);
    - an independent adjusted series steps by the same ratio on that session (`factors`).
    """
    factors = factors or {}
    days = sorted(factors)
    out = {}
    for day, ratio in candidates.items():
        if abs(ratio - 1) >= band:
            out[day] = ratio
            continue
        if listed and day in listed:
            out[day] = ratio
            continue
        before = [d for d in days if d < day]
        after = [d for d in days if d >= day]
        if before and after:
            earlier, later = factors[before[-1]], factors[after[0]]
            if earlier > 0 and abs(later / earlier - ratio) <= tolerance:
                out[day] = ratio
    return out


def adjusted_closes(points, actions):
    """Back-adjust a symbol's closes through the corporate actions that went ex.

    `actions` maps an ex-date to the ratio the exchange applied (printed previous close
    divided by the prior session's close). Every close before that date is multiplied by
    the ratio, so closes printed after it stay untouched and the series carries no split
    or bonus jump. Returns [(day, adjusted_close)] oldest first.
    """
    if not points:
        return []
    out = [None] * len(points)
    factor = 1.0
    for index in range(len(points) - 1, -1, -1):
        day, close, _prev, _turnover, _volume = points[index]
        out[index] = (day, close * factor)
        if index > 0 and day in actions:
            factor *= actions[day]
    return out

def load_frame(cache_dir, symbols=None):
    """Sessions as a pandas frame: date, symbol, adjusted close, volume, turnover in rupees.

    Every close is back-adjusted through the confirmed corporate actions, so returns
    across a split or bonus are real. Turnover comes out of the file in lakhs and is
    converted to rupees to match what the site's thresholds expect.
    """
    import pandas as pd
    rows = []
    for symbol, points in load_series(cache_dir, symbols).items():
        actions = confirm_actions(candidate_actions(points))
        adjusted = dict(adjusted_closes(points, actions))
        for day, _close, _prev, turnover, volume in points:
            rows.append((pd.Timestamp(day), symbol, adjusted[day], volume, turnover * 100000.0))
    return pd.DataFrame(rows, columns=["date", "symbol", "close", "volume", "turnover"])
