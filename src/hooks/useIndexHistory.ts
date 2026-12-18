import { useEffect, useState } from 'react';
import { fetchHistory, type HistorySeries } from '@/services/historyService';

const REFRESH_MS = 10 * 60_000;

/**
 * Daily closes for index symbols, so a day change can be measured against the
 * sessions the feed has actually published. Refreshed every ten minutes: the
 * daily bar only changes once a session.
 */
export const useIndexHistory = (symbols: string[]) => {
  const key = symbols.join(',');
  const [history, setHistory] = useState<Map<string, HistorySeries>>(() => new Map());

  useEffect(() => {
    let alive = true;
    const list = key.split(',').filter(Boolean);
    const load = async () => {
      const pairs = await Promise.all(
        list.map(async (symbol) => [symbol, await fetchHistory(symbol, '1mo')] as const),
      );
      if (alive) setHistory(new Map(pairs));
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [key]);

  return history;
};
