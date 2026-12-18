import { describe, expect, it } from 'vitest';
import { correctIndexQuote, correctIndexValue } from '../indexQuote';
import type { StockQuote } from '../multiSourceDataService';
import type { HistorySeries } from '../historyService';
const now = Date.parse('2026-09-29T08:00:00Z');
const q: StockQuote = { symbol: '^NSEI', name: 'NIFTY 50', price: 22663.6, change: -476.9, changePercent: -2.06, previousClose: 23140.5, source: 'yahoo', timestamp: now };
const h: HistorySeries = { symbol: '^NSEI', source: 'yahoo', points: [
  { t: Date.parse('2026-09-25T03:45:00Z'), c: 23140.5 },
  { t: Date.parse('2026-09-28T03:45:00Z'), c: 22780.25 },
  { t: Date.parse('2026-09-29T03:45:00Z'), c: 22663.6 },
] };
describe('index quote correction from daily history', () => {
  it('uses last completed session, never the stale meta field', () => {
    const corrected = correctIndexQuote(q, h, now);
    expect(corrected.previousClose).toBe(22780.25);
    expect(corrected.change).toBeCloseTo(-116.65);
    expect(corrected.changePercent).toBeCloseTo(-0.512, 2);
  });
  it('shows the last completed session move before the next open, not a flat zero', () => {
    const preOpen = Date.parse('2026-09-30T03:00:00Z'); // 08:30 IST, before the next session
    const stale: StockQuote = { ...q, price: 22663.6, change: 0, changePercent: 0 };
    const corrected = correctIndexQuote(stale, h, preOpen);
    expect(corrected.previousClose).toBe(22780.25);
    expect(corrected.change).toBeCloseTo(-116.65);
    expect(corrected.changePercent).toBeCloseTo(-0.512, 2);
  });
  it('treats a rounded price as the same print as the raw close', () => {
    const preOpen = Date.parse('2026-09-30T03:00:00Z');
    const rounded: StockQuote = { ...q, price: 22663.6, change: 0, changePercent: 0 };
    const raw: HistorySeries = { ...h, points: [
      { t: Date.parse('2026-09-25T03:45:00Z'), c: 23140.5 },
      { t: Date.parse('2026-09-28T03:45:00Z'), c: 22780.25 },
      { t: Date.parse('2026-09-29T03:45:00Z'), c: 22663.599609375 },
    ] };
    expect(correctIndexQuote(rounded, raw, preOpen).changePercent).toBeCloseTo(-0.512, 2);
  });
  it('never corrects from simulated or missing history', () => {
    expect(correctIndexQuote(q, { ...h, source: 'sample' }, now)).toEqual(q);
    expect(correctIndexQuote(q, { ...h, points: [] }, now)).toEqual(q);
  });
  it('reports a closed session the daily history has not published yet against the last published close', () => {
    const afterClose = Date.parse('2026-12-17T22:56:00Z'); // 18 Dec 04:26 IST
    const lagging: HistorySeries = { symbol: '^CNXIT', source: 'yahoo', points: [
      { t: Date.parse('2026-12-14T03:45:00Z'), c: 33937.5 },
      { t: Date.parse('2026-12-15T03:45:00Z'), c: 33867.05078125 },
      { t: Date.parse('2026-12-16T03:45:00Z'), c: 32949.80078125 },
      { t: Date.parse('2026-12-17T03:45:00Z'), c: Number.NaN },
    ] };
    const stalePrev: StockQuote = { symbol: '^CNXIT', name: 'NIFTY IT', price: 32258.3, change: -1679.2, changePercent: -4.95, previousClose: 33937.5, source: 'yahoo', timestamp: Date.parse('2026-12-17T19:56:00Z') };
    const corrected = correctIndexQuote(stalePrev, lagging, afterClose);
    expect(corrected.previousClose).toBeCloseTo(32949.80078125);
    expect(corrected.change).toBeCloseTo(-691.50078125);
    expect(corrected.changePercent).toBeCloseTo(-2.0987, 3);
  });
});

describe('correctIndexValue for a raw index price', () => {
  const lagging: HistorySeries = { symbol: '^CNXIT', source: 'yahoo', points: [
    { t: Date.parse('2026-12-14T03:45:00Z'), c: 33937.5 },
    { t: Date.parse('2026-12-15T03:45:00Z'), c: 33867.05078125 },
    { t: Date.parse('2026-12-16T03:45:00Z'), c: 32949.80078125 },
    { t: Date.parse('2026-12-17T03:45:00Z'), c: Number.NaN },
  ] };
  const afterClose = Date.parse('2026-12-17T22:56:00Z'); // 18 Dec 04:26 IST

  it('measures a price the daily history has not published against the last published close', () => {
    const value = correctIndexValue(32258.3, lagging, afterClose, afterClose);
    expect(value).not.toBeNull();
    expect(value!.previousClose).toBeCloseTo(32949.80078125);
    expect(value!.change).toBeCloseTo(-691.50078125);
    expect(value!.changePercent).toBeCloseTo(-2.0987, 3);
  });

  it('reports the completed session move when the price is that close', () => {
    const value = correctIndexValue(32949.80078125, lagging, afterClose, afterClose);
    expect(value!.previousClose).toBeCloseTo(33867.05078125);
    expect(value!.changePercent).toBeCloseTo(-2.7088, 3);
  });

  it('never corrects from simulated history or a missing price', () => {
    expect(correctIndexValue(32258.3, { ...lagging, source: 'sample' }, afterClose, afterClose)).toBeNull();
    expect(correctIndexValue(Number.NaN, lagging, afterClose, afterClose)).toBeNull();
  });
});
