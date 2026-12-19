import { describe, expect, it } from 'vitest';
import { formatDebtToEquity, scoreFundamentals } from '../FundamentalAnalysis';

const rel = { peRatio: 20.53, roe: 8.76, debtToEquity: 44.33, currentRatio: 1.14, operatingMargin: 11.22 };

describe('fundamental score', () => {
  it('scores out of 100, not out of 25', () => {
    // PE 20.53 -> 20, ROE 8.76 -> 5, D/E 44.33 -> 25, CR 1.14 -> 15, margin 11.22 -> 15 = 80 of 125
    expect(scoreFundamentals(rel)).toBe(64);
  });
  it('lets a company reach the top of the scale', () => {
    expect(scoreFundamentals({ peRatio: 12, roe: 25, debtToEquity: 20, currentRatio: 2, operatingMargin: 25 })).toBe(100);
  });
  it('lets a company reach the bottom of the scale', () => {
    expect(scoreFundamentals({ peRatio: 60, roe: 2, debtToEquity: 300, currentRatio: 0.5, operatingMargin: 3 })).toBe(20);
  });
  it('only counts factors it has', () => {
    expect(scoreFundamentals({ peRatio: 12, roe: null, debtToEquity: null, currentRatio: null, operatingMargin: null })).toBe(100);
  });
  it('keeps estimated inputs worth less than measured ones', () => {
    const estimated = scoreFundamentals({ ...rel, isEstimated: true });
    expect(estimated).toBeLessThan(scoreFundamentals(rel));
  });
  it('returns the neutral default when there is nothing to score', () => {
    expect(scoreFundamentals({ peRatio: null, roe: null, debtToEquity: null, currentRatio: null, operatingMargin: null })).toBe(50);
  });
});

describe('debt to equity', () => {
  it('prints Yahoo percent as a ratio', () => {
    expect(formatDebtToEquity(44.33)).toBe('0.44');
    expect(formatDebtToEquity(120)).toBe('1.20');
  });
  it('prints N/A when missing', () => {
    expect(formatDebtToEquity(null)).toBe('N/A');
    expect(formatDebtToEquity(undefined)).toBe('N/A');
  });
});
