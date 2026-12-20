import { describe, expect, it } from 'vitest';
import { sentimentFor } from '../newsService';

describe('news sentiment tags', () => {
  it('tags a falling market negative', () => {
    expect(sentimentFor('Sensex falls 500 points as bank stocks decline')).toBe('negative');
  });
  it('tags a rising market positive', () => {
    expect(sentimentFor('Stocks rally as quarterly profit rises 20%')).toBe('positive');
  });
  it('does not read "Executive" as "cut"', () => {
    expect(sentimentFor('Executive reshuffle at Infosys')).toBe('neutral');
  });
  it('does not read "against" as "gain"', () => {
    expect(sentimentFor('Shareholders vote against the merger')).toBe('neutral');
  });
  it('does not read "enterprise" as "rise"', () => {
    expect(sentimentFor('Enterprise software spending slows')).toBe('neutral');
  });
  it('reads a plain directional word', () => {
    expect(sentimentFor('Nvidia stock down 24% in 2026')).toBe('negative');
    expect(sentimentFor('Midcaps slide as a broad selloff builds')).toBe('negative');
    expect(sentimentFor('Shares sink after the guidance cut')).toBe('negative');
  });
  it('does not match a directional word inside a longer word', () => {
    expect(sentimentFor('Shutdown announced at the plant')).toBe('neutral');
  });
  it('returns neutral when there is nothing to score', () => {
    expect(sentimentFor('Board meeting scheduled for Tuesday')).toBe('neutral');
  });
});
