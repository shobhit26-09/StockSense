import { describe, expect, it } from 'vitest';
import { convertToTradingViewSymbol } from '../StockChart';

describe('TradingView symbol conversion', () => {
  it('maps the lower-case tickers Yahoo sends to an exchange-qualified symbol', () => {
    expect(convertToTradingViewSymbol('reliance.ns')).toBe('NSE:RELIANCE');
    expect(convertToTradingViewSymbol('RELIANCE.NS')).toBe('NSE:RELIANCE');
    expect(convertToTradingViewSymbol('tcs.ns')).toBe('NSE:TCS');
  });
  it('charts the BSE listing only when the ticker is a BSE one', () => {
    expect(convertToTradingViewSymbol('reliance.bo')).toBe('BSE:RELIANCE');
  });
  it('keeps a bare ticker on NSE, where the quote comes from', () => {
    expect(convertToTradingViewSymbol('infy')).toBe('NSE:INFY');
  });
  it('maps the HDFC alias to the merged HDFCBANK ticker', () => {
    expect(convertToTradingViewSymbol('hdfc.ns')).toBe('NSE:HDFCBANK');
  });
  it('falls back to the index for a missing symbol', () => {
    expect(convertToTradingViewSymbol('')).toBe('BSE:SENSEX');
    expect(convertToTradingViewSymbol('N/A')).toBe('BSE:SENSEX');
  });
  it('never emits a Yahoo suffix inside a TradingView symbol', () => {
    for (const s of ['reliance.ns', 'RELIANCE.NS', 'sbin.bo', 'itc']) {
      expect(convertToTradingViewSymbol(s)).not.toMatch(/\.(NS|BO)$/i);
    }
  });
});
