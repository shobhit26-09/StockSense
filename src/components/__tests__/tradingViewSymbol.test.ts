import { describe, expect, it } from 'vitest';
import { parseTicker } from '../StockChart';

describe('chart ticker parsing', () => {
  it('reads a lower-case Yahoo ticker', () => {
    expect(parseTicker('reliance.ns')).toEqual({ base: 'RELIANCE', exchange: 'NSE', yahoo: 'RELIANCE.NS' });
    expect(parseTicker('tcs.ns').base).toBe('TCS');
  });
  it('keeps the BSE listing only for BSE tickers', () => {
    expect(parseTicker('reliance.bo')).toEqual({ base: 'RELIANCE', exchange: 'BSE', yahoo: 'RELIANCE.BO' });
  });
  it('assumes NSE for a bare ticker, where the quote comes from', () => {
    expect(parseTicker('infy')).toEqual({ base: 'INFY', exchange: 'NSE', yahoo: 'INFY.NS' });
  });
  it('returns no Yahoo ticker when there is no symbol', () => {
    expect(parseTicker('').yahoo).toBe('');
    expect(parseTicker('N/A').yahoo).toBe('');
  });
});
