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
  // Outside session hours the feed keeps reporting the last close as the price, so
  // price minus close is zero and every index would read a flat 0.00%. Report the
  // completed session's own move instead, which is what the exchange shows then.
  // Decide from the clock: a stale feed can stamp its last print with today's date.
  const nowMinutes = istParts(now).minutes;
  const weekday = new Date(now).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const weekend = weekday === 'Sat' || weekday === 'Sun';
  const outsideSession = weekend || nowMinutes < 9 * 60 + 15 || nowMinutes >= CLOSE_MINUTES;
  const sameAsClose = Math.abs(quote.price - close) <= Math.max(0.01, Math.abs(close) * 1e-4);
  if (earlier && (outsideSession || sameAsClose)) {
    const change = close - earlier.c;
    return { ...quote, change, changePercent: (100 * change) / earlier.c, previousClose: earlier.c };
  }
  const change = quote.price - close;
  return { ...quote, change, changePercent: (100 * change) / close, previousClose: close };
};
