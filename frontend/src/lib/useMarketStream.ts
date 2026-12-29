import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiUrl } from '@/lib/apiClient';

export type MarketStreamStatus = 'LIVE' | 'CONNECTING' | 'POLLING';

/**
 * Subscribes to Bantler Core Server-Sent Events (/api/v1/market/stream) to refresh market flow,
 * order books, candles, and executions immediately upon simulator ticks or order matches.
 * Falls back cleanly to React Query intervals if EventSource disconnects.
 */
export function useMarketStream(enabled = true): MarketStreamStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<MarketStreamStatus>(enabled ? 'CONNECTING' : 'POLLING');

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      setStatus('POLLING');
      return;
    }

    let closed = false;
    let source: EventSource | null = null;

    const connect = () => {
      if (closed) return;
      setStatus('CONNECTING');
      source = new EventSource(apiUrl('/api/v1/market/stream'), { withCredentials: true });

      source.addEventListener('connected', () => {
        if (!closed) setStatus('LIVE');
      });

      source.addEventListener('market-tick', (event) => {
        if (closed) return;
        setStatus('LIVE');
        let reason = 'TICK';
        let symbol = 'ALL';
        try {
          const parsed = JSON.parse((event as MessageEvent).data) as { reason?: string; symbol?: string };
          if (parsed.reason) reason = parsed.reason;
          if (parsed.symbol) symbol = parsed.symbol;
        } catch {
          // Ignore malformed event payload
        }

        void queryClient.invalidateQueries({ queryKey: ['market-flow'] });
        void queryClient.invalidateQueries({ queryKey: ['instruments'] });
        void queryClient.invalidateQueries({ queryKey: ['simulator-status'] });

        if (symbol !== 'ALL') {
          void queryClient.invalidateQueries({ queryKey: ['orderbook', symbol] });
          void queryClient.invalidateQueries({ queryKey: ['marketTrades', symbol] });
          void queryClient.invalidateQueries({ queryKey: ['candles', symbol] });
        } else {
          void queryClient.invalidateQueries({ queryKey: ['orderbook'] });
          void queryClient.invalidateQueries({ queryKey: ['marketTrades'] });
          void queryClient.invalidateQueries({ queryKey: ['candles'] });
        }

        if (reason === 'ORDER' || reason === 'CANCEL') {
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
          void queryClient.invalidateQueries({ queryKey: ['trades'] });
          void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
        }
      });

      source.onerror = () => {
        if (!closed) {
          setStatus('POLLING');
        }
      };
    };

    connect();

    return () => {
      closed = true;
      source?.close();
    };
  }, [enabled, queryClient]);

  return status;
}
