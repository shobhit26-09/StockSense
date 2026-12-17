import type { StockQuote } from '@/services/multiSourceDataService';
import type { HistorySeries } from '@/services/historyService';

const CLOSE_MINUTES = 15 * 60 + 30;

/** Weekday-independent IST day key and minutes-since-midnight for an instant. */
const istParts = (t: number) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(t);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
};

/** Interim quote repair before the revised edge function is deployed.
 * Yahoo daily history has yesterday's completed close. Never use chartPreviousClose
 * from an intraday result, which can be an extra session old. */
export const correctIndexQuote = (quote: StockQuote, history: HistorySeries, now = Date.now()): StockQuote => {
  if (quote.source !== 'yahoo' || history.source !== 'yahoo' || !quote.price || !history.points.length) return quote;
  const today = istParts(now).day;
  const afterClose = istParts(now).minutes >= CLOSE_MINUTES;
  const usable = (p: { c: number }) => Number.isFinite(p.c) && p.c > 0;
  const completed = (p: { t: number }) => {
    const d = istParts(p.t).day;
    return (d < today || (afterClose && d === today)) && now - p.t < 8 * 86_400_000 && usable(p);
  };
  const lastIndex = history.points.reduce((found, p, i) => (completed(p) ? i : found), -1);
  if (lastIndex < 0) return { ...quote, change: Number.NaN, changePercent: Number.NaN, previousClose: Number.NaN };
  const close = history.points[lastIndex].c;
  const earlier = [...history.points.slice(0, lastIndex)].reverse().find(usable);
  const sameAsClose = Math.abs(quote.price - close) <= Math.max(0.01, Math.abs(close) * 1e-4);
  // A price that is newer than the last completed close is a print the daily history
  // has not published yet: the session in progress, or a session that closed while
  // Yahoo's daily bar was still empty. Report it against that close. Only when the
  // feed is still carrying the completed close itself (pre-open, weekend, or a stale
  // feed stamping an old print with today's date) report that session's own move.
  const quoteIsNewer = Number.isFinite(quote.timestamp) && quote.timestamp > history.points[lastIndex].t;
  if (earlier && (sameAsClose || !quoteIsNewer)) {
    const change = close - earlier.c;
    return { ...quote, change, changePercent: (100 * change) / earlier.c, previousClose: earlier.c };
  }
  const change = quote.price - close;
  return { ...quote, change, changePercent: (100 * change) / close, previousClose: close };
};
