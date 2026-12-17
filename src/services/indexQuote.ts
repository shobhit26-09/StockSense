import type { StockQuote } from '@/services/multiSourceDataService';
import type { HistorySeries } from '@/services/historyService';

/** Interim quote repair before the revised edge function is deployed.
 * Yahoo daily history has yesterday's completed close. Never use chartPreviousClose
 * from an intraday result, which can be an extra session old. */
export const correctIndexQuote = (quote: StockQuote, history: HistorySeries, now = Date.now()): StockQuote => {
  if (quote.source !== 'yahoo' || history.source !== 'yahoo' || !quote.price || !history.points.length) return quote;
  const day = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const currentDay = day(now);
  const usable = (p: { t: number; c: number }) => Number.isFinite(p.c) && p.c > 0;
  const lastCompletedIndex = history.points.reduce(
    (found, p, i) => (day(p.t) < currentDay && now - p.t < 8 * 86_400_000 && usable(p) ? i : found),
    -1,
  );
  if (lastCompletedIndex < 0) return { ...quote, change: Number.NaN, changePercent: Number.NaN, previousClose: Number.NaN };
  const prev = history.points[lastCompletedIndex].c;
  // Before the next session's first print, and again after the close, the feed reports
  // the last completed close as the price, so price minus prev is exactly zero and every
  // index would read 0.00%. Report that completed session's own move instead, which is
  // what the exchange and every other quote page show at those hours.
  const earlier = [...history.points.slice(0, lastCompletedIndex)].reverse().find(usable);
  // The feed rounds the price to two decimals while the history keeps the raw close,
  // so treat a difference inside a basis point as the same print.
  const sameAsClose = Math.abs(quote.price - prev) <= Math.max(0.01, Math.abs(prev) * 1e-4);
  if (earlier && sameAsClose) {
    const change = prev - earlier.c;
    return { ...quote, change, changePercent: (100 * change) / earlier.c, previousClose: earlier.c };
  }
  const change = quote.price - prev;
  return { ...quote, change, changePercent: (100 * change) / prev, previousClose: prev };
};
