/**
 * Index heatmap tiles.
 *
 * Every tile must show a figure that came from the feed, or say it has none.
 * A missing quote is not a 0.00% move, so an unavailable tile carries no
 * change value at all and the UI renders a dash instead.
 */

/** Indian indices shown on the heatmap, with the symbols the public feed serves. */
export const HEATMAP_INDICES = [
  { name: 'NIFTY 50', symbol: '^NSEI', displayName: 'NIFTY 50' },
  { name: 'SENSEX', symbol: '^BSESN', displayName: 'SENSEX' },
  { name: 'NIFTY Bank', symbol: '^NSEBANK', displayName: 'BANK NIFTY' },
  { name: 'NIFTY IT', symbol: '^CNXIT', displayName: 'NIFTY IT' },
  { name: 'NIFTY Midcap 50', symbol: '^NSEMDCP50', displayName: 'MIDCAP 50' },
  { name: 'NIFTY Pharma', symbol: '^CNXPHARMA', displayName: 'PHARMA' },
  { name: 'NIFTY Auto', symbol: '^CNXAUTO', displayName: 'AUTO' },
  { name: 'NIFTY FMCG', symbol: '^CNXFMCG', displayName: 'FMCG' },
  { name: 'NIFTY Metal', symbol: '^CNXMETAL', displayName: 'METAL' },
  { name: 'NIFTY Realty', symbol: '^CNXREALTY', displayName: 'REALTY' },
  { name: 'NIFTY Energy', symbol: '^CNXENERGY', displayName: 'ENERGY' },
  { name: 'NIFTY Smallcap 250', symbol: 'NIFTYSMLCAP250.NS', displayName: 'SMALLCAP' },
];

const hasRealQuote = (quote) =>
  !!quote &&
  Number.isFinite(quote.price) &&
  quote.price > 0 &&
  Number.isFinite(quote.changePercent);

/**
 * Turn fetched quotes into tiles.
 *
 * @param {typeof HEATMAP_INDICES} definitions tiles to build
 * @param {{ get: (symbol: string) => any }} quotes result map from the quote service
 * @param {Array} previous tiles from the last successful fetch, kept when a refresh misses
 */
export function buildHeatmapTiles(definitions, quotes, previous) {
  const kept = Array.isArray(previous) ? previous : [];
  return definitions.map((definition) => {
    const quote = quotes && typeof quotes.get === 'function' ? quotes.get(definition.symbol) : null;
    if (hasRealQuote(quote)) {
      return {
        name: definition.displayName,
        symbol: definition.symbol,
        available: true,
        value: quote.price,
        change: quote.changePercent,
      };
    }
    const cached = kept.find((tile) => tile && tile.symbol === definition.symbol && tile.available);
    if (cached) return cached;
    return { name: definition.displayName, symbol: definition.symbol, available: false };
  });
}
