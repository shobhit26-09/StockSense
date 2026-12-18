import { useState, useEffect, useCallback } from 'react';
import { Activity, RefreshCw, TrendingUp, TrendingDown } from 'lucide-react';
import { fetchMultipleQuotesRacing } from '@/services/multiSourceDataService';
import { HEATMAP_INDICES, buildHeatmapTiles } from '@/lib/heatmapTiles.js';
import { correctIndexValue } from '@/services/indexQuote';
import { useIndexHistory } from '@/hooks/useIndexHistory';

interface IndexTile {
  name: string;
  symbol: string;
  available: boolean;
  change?: number;
  value?: number;
}

let cachedData: IndexTile[] | null = null;
let cachedWithHistory = false;
let lastFetchTime = 0;
const CACHE_DURATION = 20000;

const IndicesHeatmap = () => {
  const [indexData, setIndexData] = useState<IndexTile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const history = useIndexHistory(HEATMAP_INDICES.map((index) => index.symbol));

  const fetchIndexData = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && cachedData && cachedWithHistory && now - lastFetchTime < CACHE_DURATION) {
      setIndexData(cachedData);
      setIsLoading(false);
      return;
    }
    const symbols = HEATMAP_INDICES.map(s => s.symbol);
    const results = await fetchMultipleQuotesRacing(symbols, 5000);
    // The feed's own previous close for an index can be two sessions old. Measure
    // the day change against the daily closes it actually published instead.
    const corrected = new Map(results);
    corrected.forEach((quote, symbol) => {
      const series = history.get(symbol);
      const value = series ? correctIndexValue(quote.price, series, Date.now(), quote.timestamp) : null;
      if (value) corrected.set(symbol, { ...quote, ...value });
    });
    const processed = buildHeatmapTiles(HEATMAP_INDICES, corrected, cachedData) as IndexTile[];
    cachedData = processed;
    cachedWithHistory = history.size > 0;
    lastFetchTime = now;
    setIndexData(processed);
    setLastUpdate(new Date());
    setIsLoading(false);
  }, [history]);

  useEffect(() => {
    fetchIndexData();
    const t = setInterval(() => fetchIndexData(), 20000);
    return () => clearInterval(t);
  }, [fetchIndexData]);

  const getTileStyle = (change: number | null) => {
    if (change === null) {
      return {
        background: 'transparent',
        borderColor: 'hsl(var(--border))',
        valueClass: 'text-muted-foreground',
      };
    }
    const intensity = Math.min(Math.abs(change) / 2.5, 1);
    if (change >= 0) {
      return {
        background: `rgba(34,197,94,${0.06 + intensity * 0.18})`,
        borderColor: `rgba(34,197,94,${0.15 + intensity * 0.25})`,
        valueClass: 'text-success',
      };
    }
    return {
      background: `rgba(239,68,68,${0.06 + intensity * 0.18})`,
      borderColor: `rgba(239,68,68,${0.15 + intensity * 0.25})`,
      valueClass: 'text-destructive',
    };
  };

  if (isLoading && indexData.length === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">Sector Overview</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {[...Array(12)].map((_, i) => (
            <div key={i} className="h-16 bg-muted/10 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const missing = indexData.filter((tile) => !tile.available).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">Sector Overview</h2>
          </div>
          <div className="flex items-center gap-1 px-2 py-0.5 bg-success/10 rounded-full">
            <div className="w-1.5 h-1.5 bg-success rounded-full live-indicator" />
            <span className="text-[10px] font-medium text-success">Live</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdate && (
            <span className="text-[10px] font-mono text-muted-foreground hidden sm:block">
              {lastUpdate.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={() => fetchIndexData(true)}
            type="button"
            aria-label="Refresh index heatmap"
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {indexData.map((index) => {
          const change = index.available && Number.isFinite(index.change) ? (index.change as number) : null;
          const s = getTileStyle(change);
          const pos = (change ?? 0) >= 0;
          return (
            <div
              key={index.symbol}
              className="rounded-lg p-3 border transition-colors cursor-default"
              style={{ background: s.background, borderColor: s.borderColor }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-medium text-foreground/70 truncate leading-tight">
                  {index.name}
                </span>
                {change === null ? null : pos
                  ? <TrendingUp className={`w-3 h-3 ${s.valueClass} flex-shrink-0`} />
                  : <TrendingDown className={`w-3 h-3 ${s.valueClass} flex-shrink-0`} />}
              </div>
              {change === null ? (
                <div className="text-sm font-mono font-bold text-muted-foreground" title="The feed returned no figure for this index">
                  —
                </div>
              ) : (
                <>
                  {index.value ? (
                    <div className="text-xs font-mono font-semibold text-foreground mb-0.5">
                      {index.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </div>
                  ) : null}
                  <div className={`text-sm font-mono font-bold ${s.valueClass}`}>
                    {pos ? '+' : ''}{change.toFixed(2)}%
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      {missing > 0 && (
        <p className="text-[10px] text-muted-foreground">
          — means the feed returned no figure for that index.
        </p>
      )}
    </div>
  );
};

export default IndicesHeatmap;
