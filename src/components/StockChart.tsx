import { Button } from '@/components/ui/button';
import { Search, Maximize2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchHistory, type HistoryRange, type HistorySeries } from '@/services/historyService';

interface StockChartProps {
  data: any;
  onSearchClick?: () => void;
}

/** Yahoo sends lower-case tickers ("reliance.ns"), so upper-case before reading
 * the suffix. The exchange is taken from that suffix, because the page's
 * reference quote is the NSE listing. */
export const parseTicker = (symbol: string): { base: string; exchange: 'NSE' | 'BSE'; yahoo: string } => {
  const raw = (symbol || '').trim().toUpperCase();
  const exchange = raw.endsWith('.BO') ? 'BSE' : 'NSE';
  const base = raw.replace(/\.(NS|BO)$/, '');
  const usable = base && base !== 'N/A';
  return { base, exchange, yahoo: usable ? `${base}.${exchange === 'BSE' ? 'BO' : 'NS'}` : '' };
};

const RANGES: { key: HistoryRange; label: string }[] = [
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1y', label: '1Y' },
];

const fmt = (v: number) =>
  v.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

const StockChart = ({ data, onSearchClick }: StockChartProps) => {
  const ticker = parseTicker(data?.info?.symbol || '');
  const companyName = data?.info?.longName || data?.info?.shortName || 'Unknown Company';
  const [range, setRange] = useState<HistoryRange>('3mo');
  const [series, setSeries] = useState<HistorySeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!ticker.yahoo) { setSeries(null); setLoading(false); return; }
    setLoading(true);
    fetchHistory(ticker.yahoo, range)
      .then((next) => { if (!cancelled) setSeries(next); })
      .catch(() => { if (!cancelled) setSeries(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ticker.yahoo, range, reloadKey]);

  const refresh = useCallback(() => setReloadKey((n) => n + 1), []);

  const chart = useMemo(() => {
    if (!series || series.source !== 'yahoo' || series.points.length < 2) return null;
    const points = series.points.filter((p) => Number.isFinite(p.c) && p.c > 0);
    if (points.length < 2) return null;
    return { points, first: points[0].c, last: points[points.length - 1].c };
  }, [series]);

  const up = chart ? chart.last >= chart.first : true;
  const color = up ? '#22c55e' : '#ef4444';
  const unavailable = !loading && !chart;

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-4 mb-5 pb-4 border-b border-border/40">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <span className="font-mono">{ticker.base || '—'}</span>
            <span>{ticker.exchange} · daily closes</span>
          </div>
          <h2 className="text-lg font-semibold text-foreground mt-1 tracking-tight">Price chart</h2>
          {companyName !== 'Unknown Company' && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{companyName}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button onClick={refresh} variant="ghost" size="sm" disabled={loading} className="h-8 w-8 p-0" aria-label="Refresh chart">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button onClick={() => setIsFullscreen((v) => !v)} variant="ghost" size="sm" className="h-8 w-8 p-0 hidden sm:flex" aria-label="Toggle chart height">
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
          {onSearchClick && (
            <Button onClick={onSearchClick} variant="outline" size="sm" className="h-8 ml-1">
              <Search className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline text-xs">Search</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 mb-3">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setRange(r.key)}
            aria-pressed={range === r.key}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              range === r.key ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className={`w-full rounded-lg border border-border/40 bg-background ${isFullscreen ? 'h-[640px]' : 'h-[320px] sm:h-[420px]'}`}>
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading price history…</div>
        ) : chart ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart.points} margin={{ top: 10, right: 8, bottom: 6, left: 8 }}>
              <defs>
                <linearGradient id="stockFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                scale="time"
                tickFormatter={(t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                tick={{ fontSize: 10, fill: 'currentColor' }}
                stroke="currentColor"
                className="text-muted-foreground"
                minTickGap={40}
              />
              <YAxis
                domain={[(min: number) => Math.min(min, chart.first), (max: number) => Math.max(max, chart.first)]}
                tickFormatter={(v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                tick={{ fontSize: 10, fill: 'currentColor' }}
                stroke="currentColor"
                className="text-muted-foreground"
                width={56}
              />
              <ReferenceLine y={chart.first} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 4" />
              <Tooltip
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <div className="rounded-lg border border-border bg-background px-3 py-2 shadow-lg">
                      <div className="font-mono text-[13px] text-foreground">{fmt(payload[0].value as number)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {new Date((payload[0].payload as { t: number }).t).toLocaleDateString('en-IN', {
                          day: 'numeric', month: 'short', year: 'numeric',
                        })}
                      </div>
                    </div>
                  ) : null
                }
              />
              <Area type="monotone" dataKey="c" stroke={color} strokeWidth={2} fill="url(#stockFill)" animationDuration={600} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
            {unavailable ? 'Price history is unavailable right now. No sample chart is shown.' : 'Loading price history…'}
          </div>
        )}
      </div>

      <p className="mt-3 text-[10px] text-muted-foreground/80 text-center">
        Daily closes from Yahoo Finance, may be delayed. The line is the {range === '1mo' ? 'last month' : range === '3mo' ? 'last three months' : range === '6mo' ? 'last six months' : 'last year'} of closing prices, not a forecast.
      </p>
    </div>
  );
};

export default StockChart;
