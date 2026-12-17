import { describe, expect, it } from 'vitest';
import { HEATMAP_INDICES, buildHeatmapTiles } from '../heatmapTiles.js';

const quotesFrom = (entries) => new Map(entries.map(([symbol, quote]) => [symbol, quote]));

describe('heatmap tiles', () => {
  it('shows a tile only from a quote that carries a price and a change', () => {
    const tiles = buildHeatmapTiles(
      [{ name: 'NIFTY Pharma', symbol: '^CNXPHARMA', displayName: 'PHARMA' }],
      quotesFrom([['^CNXPHARMA', { price: 31231.5, changePercent: 3.33 }]]),
      null
    );
    expect(tiles).toEqual([{ name: 'PHARMA', symbol: '^CNXPHARMA', available: true, value: 31231.5, change: 3.33 }]);
  });

  it('marks a tile unavailable when the feed returns nothing, instead of a 0.00% move', () => {
    const tiles = buildHeatmapTiles(
      [{ name: 'NIFTY Metal', symbol: '^CNXMETAL', displayName: 'METAL' }],
      quotesFrom([]),
      null
    );
    expect(tiles[0].available).toBe(false);
    expect(tiles[0].change).toBeUndefined();
    expect(tiles[0].value).toBeUndefined();
  });

  it('treats a zero price as no quote', () => {
    const tiles = buildHeatmapTiles(
      [{ name: 'NIFTY Realty', symbol: '^CNXREALTY', displayName: 'REALTY' }],
      quotesFrom([['^CNXREALTY', { price: 0, changePercent: 0 }]]),
      null
    );
    expect(tiles[0].available).toBe(false);
  });

  it('keeps the last real reading when a refresh misses that index', () => {
    const previous = [{ name: 'ENERGY', symbol: '^CNXENERGY', available: true, value: 36451.7, change: -0.68 }];
    const tiles = buildHeatmapTiles(
      [{ name: 'NIFTY Energy', symbol: '^CNXENERGY', displayName: 'ENERGY' }],
      quotesFrom([]),
      previous
    );
    expect(tiles[0]).toEqual(previous[0]);
  });

  it('does not resurrect a tile that never had a figure', () => {
    const previous = [{ name: 'METAL', symbol: '^CNXMETAL', available: false }];
    const tiles = buildHeatmapTiles(
      [{ name: 'NIFTY Metal', symbol: '^CNXMETAL', displayName: 'METAL' }],
      quotesFrom([]),
      previous
    );
    expect(tiles[0].available).toBe(false);
  });

  it('gives every heatmap tile its own symbol, so two tiles cannot show one index', () => {
    const symbols = HEATMAP_INDICES.map((index) => index.symbol);
    expect(new Set(symbols).size).toBe(symbols.length);
  });

  it('uses index symbols the public feed serves, not the NIFTY<NAME>.NS aliases it does not', () => {
    for (const index of HEATMAP_INDICES) {
      expect(index.symbol).not.toMatch(/^NIFTY[A-Z]+\.NS$/);
    }
  });
});
