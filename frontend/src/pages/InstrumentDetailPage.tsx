import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatPrice, formatTimestamp } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PriceChange } from '@/components/ui/PriceChange';
import { ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { CandlestickChart } from '@/components/charts/CandlestickChart';
import { OrderBookPanel } from '@/components/trading/OrderBookPanel';
import { RecentTradesPanel } from '@/components/trading/RecentTradesPanel';

export function InstrumentDetailPage({
  symbol,
  onBack,
  onTrade,
}: {
  symbol: string;
  onBack: () => void;
  onTrade: (symbol: string) => void;
}) {
  const [timeframe, setTimeframe] = useState('1h');

  const instQuery = useQuery({
    queryKey: ['instrument', symbol],
    queryFn: () => api.getInstrument(symbol),
    refetchInterval: 4000,
  });

  const candlesQuery = useQuery({
    queryKey: ['candles', symbol, timeframe],
    queryFn: () => api.getCandles(symbol, timeframe),
    refetchInterval: 5000,
  });

  const bookQuery = useQuery({
    queryKey: ['orderbook', symbol],
    queryFn: () => api.getOrderBook(symbol, 10),
    refetchInterval: 4000,
  });

  const tradesQuery = useQuery({
    queryKey: ['marketTrades', symbol],
    queryFn: () => api.getRecentMarketTrades(symbol),
    refetchInterval: 4000,
  });

  const simQuery = useQuery({
    queryKey: ['simulator-status'],
    queryFn: () => api.getSimulatorStatus(),
    refetchInterval: 5000,
  });

  const inst = instQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Markets Explorer
        </button>
        <Button size="sm" onClick={() => onTrade(symbol)}>
          Trade {symbol} in Terminal
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      {instQuery.isError ? (
        <ErrorBanner message="Failed to load instrument metadata." onRetry={() => void instQuery.refetch()} />
      ) : !inst ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-mono text-2xl font-bold">{inst.symbol}</h1>
                  <span className="text-base font-medium text-ink-secondary">{inst.name}</span>
                  <Badge tone="accent">Simulated Instrument</Badge>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">{inst.description}</p>
              </div>
              <div className="text-right">
                <div className="font-mono tabular-nums text-2xl font-bold">
                  {formatPrice(inst.lastPrice, inst.priceScale)}
                </div>
                <PriceChange change={inst.change} changePct={inst.changePct} priceScale={inst.priceScale} />
                <div className="text-[11px] text-ink-muted mt-1">Updated {formatTimestamp(inst.updatedAt)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 border-t border-border pt-4 mt-4 text-xs">
              <div>
                <div className="text-[10px] uppercase text-ink-muted">Asset Class</div>
                <div className="font-medium mt-0.5">{inst.assetClass}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-ink-muted">Sector</div>
                <div className="font-medium mt-0.5">{inst.sector}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-ink-muted">Tick Size</div>
                <div className="font-mono mt-0.5">{inst.tickSize}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-ink-muted">Lot Size</div>
                <div className="font-mono mt-0.5">{inst.lotSize}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-ink-muted">Base Spread</div>
                <div className="font-mono mt-0.5">{inst.baseSpreadBps} bps</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-ink-muted">24h Volume</div>
                <div className="font-mono mt-0.5">{formatCompactNumber(inst.volume24h)}</div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8">
              <CandlestickChart
                symbol={inst.symbol}
                candles={candlesQuery.data ?? []}
                priceScale={inst.priceScale}
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                simulatorStatus={simQuery.data?.status}
                loading={candlesQuery.isLoading}
                height={380}
              />
            </div>
            <div className="lg:col-span-4 space-y-4">
              <OrderBookPanel
                snapshot={bookQuery.data}
                priceScale={inst.priceScale}
                quantityScale={inst.quantityScale}
                loading={bookQuery.isLoading}
              />
              <RecentTradesPanel
                trades={tradesQuery.data ?? []}
                priceScale={inst.priceScale}
                quantityScale={inst.quantityScale}
                loading={tradesQuery.isLoading}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
