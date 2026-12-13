import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import { api, ApiClientError } from '@/lib/apiClient';
import {
  formatCompactNumber,
  formatCurrency,
  formatPrice,
  formatQuantity,
  formatTimestamp,
} from '@/lib/format';
import { Badge, orderStatusTone, simulatorStatusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PriceChange } from '@/components/ui/PriceChange';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import { CandlestickChart } from '@/components/charts/CandlestickChart';
import { WatchlistSidebar } from '@/components/trading/WatchlistSidebar';
import { OrderBookPanel } from '@/components/trading/OrderBookPanel';
import { OrderEntryPanel } from '@/components/trading/OrderEntryPanel';
import { RecentTradesPanel } from '@/components/trading/RecentTradesPanel';
import type { Order } from '@/types/api';

export function DashboardPage({
  selectedSymbol,
  onSelectSymbol,
  onOpenInstrumentDetail,
}: {
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onOpenInstrumentDetail: (symbol: string) => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [timeframe, setTimeframe] = useState('1m');
  const [suggestedPrice, setSuggestedPrice] = useState<number | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [mobileMarketsOpen, setMobileMarketsOpen] = useState(false);

  const instrumentsQuery = useQuery({
    queryKey: ['instruments'],
    queryFn: () => api.listInstruments(),
    refetchInterval: 4000,
  });

  const watchlistsQuery = useQuery({
    queryKey: ['watchlists'],
    queryFn: () => api.listWatchlists(),
  });

  const portfolioQuery = useQuery({
    queryKey: ['portfolio'],
    queryFn: () => api.getPortfolio(),
    refetchInterval: 4000,
  });

  const simulatorQuery = useQuery({
    queryKey: ['simulator-status'],
    queryFn: () => api.getSimulatorStatus(),
    refetchInterval: 4000,
  });

  const candlesQuery = useQuery({
    queryKey: ['candles', selectedSymbol, timeframe],
    queryFn: () => api.getCandles(selectedSymbol, timeframe),
    refetchInterval: 4000,
  });

  const orderBookQuery = useQuery({
    queryKey: ['orderbook', selectedSymbol],
    queryFn: () => api.getOrderBook(selectedSymbol, 10),
    refetchInterval: 3000,
  });

  const marketTradesQuery = useQuery({
    queryKey: ['marketTrades', selectedSymbol],
    queryFn: () => api.getRecentMarketTrades(selectedSymbol),
    refetchInterval: 4000,
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', 'recent'],
    queryFn: () => api.listOrders({ page: 0, size: 12 }),
    refetchInterval: 4000,
  });

  const toggleWatchlistMutation = useMutation({
    mutationFn: ({
      watchlistId,
      symbol,
      currentlyInList,
    }: {
      watchlistId: string;
      symbol: string;
      currentlyInList: boolean;
    }) =>
      currentlyInList
        ? api.removeWatchlistSymbol(watchlistId, symbol)
        : api.addWatchlistSymbol(watchlistId, symbol),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlists'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => api.cancelOrder(orderId),
    onSuccess: (cancelled) => {
      setOrderToCancel(null);
      pushToast({
        tone: 'info',
        title: `Order Cancelled (${cancelled.symbol})`,
        description: `Released remaining reservation for ${cancelled.clientOrderId}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      void queryClient.invalidateQueries({ queryKey: ['orderbook', cancelled.symbol] });
    },
    onError: (err: unknown) => {
      setOrderToCancel(null);
      const msg = err instanceof ApiClientError ? err.message : 'Failed to cancel order.';
      pushToast({ tone: 'error', title: 'Cancellation Failed', description: msg });
    },
  });

  const instruments = instrumentsQuery.data ?? [];
  const activeInstrument =
    instruments.find((i) => i.symbol === selectedSymbol) ?? instruments[0];
  const portfolio = portfolioQuery.data;
  const simulator = simulatorQuery.data;
  const recentOrders = ordersQuery.data?.content ?? [];
  const openPositions = (portfolio?.positions ?? []).filter((p) => p.quantity > 0);

  return (
    <div className="space-y-4">
      {/* Top Account & Simulation Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-md border border-border bg-surface px-3.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider text-ink-muted">Portfolio Value</span>
            {portfolio && (
              <span
                className={`font-mono tabular-nums text-[11px] font-medium ${
                  portfolio.netReturnPct >= 0 ? 'text-gain' : 'text-loss'
                }`}
              >
                {portfolio.netReturnPct >= 0 ? '+' : ''}
                {portfolio.netReturnPct.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="font-mono tabular-nums text-base font-semibold mt-0.5">
            {portfolio ? formatCurrency(portfolio.totalPortfolioValue) : <Skeleton className="h-5 w-24 mt-1" />}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3.5 py-2">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">Available Cash</div>
          <div className="font-mono tabular-nums text-base font-semibold mt-0.5">
            {portfolio ? formatCurrency(portfolio.availableCash) : <Skeleton className="h-5 w-24 mt-1" />}
          </div>
          {portfolio && portfolio.reservedCash > 0 && (
            <div className="text-[10px] font-mono text-ink-muted">
              Reserved {formatCurrency(portfolio.reservedCash)}
            </div>
          )}
        </div>
        <div className="rounded-md border border-border bg-surface px-3.5 py-2">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">Unrealized P&amp;L</div>
          <div
            className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
              (portfolio?.totalUnrealizedPnl ?? 0) >= 0 ? 'text-gain' : 'text-loss'
            }`}
          >
            {portfolio ? formatCurrency(portfolio.totalUnrealizedPnl) : <Skeleton className="h-5 w-20 mt-1" />}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3.5 py-2">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">Realized P&amp;L</div>
          <div
            className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
              (portfolio?.totalRealizedPnl ?? 0) >= 0 ? 'text-gain' : 'text-loss'
            }`}
          >
            {portfolio ? formatCurrency(portfolio.totalRealizedPnl) : <Skeleton className="h-5 w-20 mt-1" />}
          </div>
        </div>
        <div className="col-span-2 md:col-span-1 rounded-md border border-border bg-surface px-3.5 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-ink-muted">Simulation</div>
            <div className="mt-1">
              {simulator ? (
                <Badge tone={simulatorStatusTone(simulator.status)}>{simulator.status}</Badge>
              ) : (
                <Skeleton className="h-5 w-16" />
              )}
            </div>
          </div>
          <div className="text-right text-[11px] font-mono text-ink-muted">
            {simulator ? `Tick #${simulator.tickCount}` : ''}
          </div>
        </div>
      </div>

      {/* Mobile Market Drawer Toggle */}
      <div className="flex lg:hidden items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setMobileMarketsOpen((v) => !v)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {mobileMarketsOpen ? 'Hide Watchlist' : `Switch Instrument (${selectedSymbol})`}
        </Button>
        {activeInstrument && (
          <button
            type="button"
            onClick={() => onOpenInstrumentDetail(activeInstrument.symbol)}
            className="text-xs text-accent hover:underline"
          >
            Instrument Details
          </button>
        )}
      </div>

      {mobileMarketsOpen && (
        <div className="lg:hidden">
          <div className="flex justify-end mb-1">
            <button
              type="button"
              onClick={() => setMobileMarketsOpen(false)}
              className="text-xs text-ink-muted inline-flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>
          <WatchlistSidebar
            instruments={instruments}
            watchlists={watchlistsQuery.data ?? []}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={(sym) => {
              onSelectSymbol(sym);
              setMobileMarketsOpen(false);
            }}
            onToggleWatchlist={(watchlistId, symbol, currentlyInList) =>
              toggleWatchlistMutation.mutate({ watchlistId, symbol, currentlyInList })
            }
          />
        </div>
      )}

      {/* Main Trading Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Watchlist Rail (Desktop) */}
        <div className="hidden lg:block lg:col-span-3">
          <WatchlistSidebar
            instruments={instruments}
            watchlists={watchlistsQuery.data ?? []}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={onSelectSymbol}
            onToggleWatchlist={(watchlistId, symbol, currentlyInList) =>
              toggleWatchlistMutation.mutate({ watchlistId, symbol, currentlyInList })
            }
          />
        </div>

        {/* Center Chart + Book + Activity */}
        <div className="lg:col-span-6 space-y-4 min-w-0">
          {instrumentsQuery.isError ? (
            <ErrorBanner
              message="Unable to load instruments from Bantler Core."
              onRetry={() => void instrumentsQuery.refetch()}
            />
          ) : !activeInstrument ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="rounded-md border border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenInstrumentDetail(activeInstrument.symbol)}
                    className="font-mono text-lg font-bold hover:text-accent transition-colors"
                  >
                    {activeInstrument.symbol}
                  </button>
                  <Badge tone="accent">Simulated</Badge>
                  <span className="text-xs text-ink-secondary">{activeInstrument.name}</span>
                </div>
                <div className="text-[11px] text-ink-muted mt-0.5">
                  {activeInstrument.sector} • Tick {activeInstrument.tickSize} • Lot {activeInstrument.lotSize} • Updated{' '}
                  {formatTimestamp(activeInstrument.updatedAt)}
                </div>
              </div>

              <div className="flex items-center gap-5">
                <div className="text-right">
                  <div className="font-mono tabular-nums text-xl font-bold">
                    {formatPrice(activeInstrument.lastPrice, activeInstrument.priceScale)}
                  </div>
                  <PriceChange
                    change={activeInstrument.change}
                    changePct={activeInstrument.changePct}
                    priceScale={activeInstrument.priceScale}
                  />
                </div>
                <div className="hidden sm:grid grid-cols-3 gap-4 border-l border-border pl-4 text-xs">
                  <div>
                    <div className="text-[10px] text-ink-muted uppercase">High</div>
                    <div className="font-mono tabular-nums">
                      {formatPrice(activeInstrument.highPrice, activeInstrument.priceScale)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted uppercase">Low</div>
                    <div className="font-mono tabular-nums">
                      {formatPrice(activeInstrument.lowPrice, activeInstrument.priceScale)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted uppercase">24h Vol</div>
                    <div className="font-mono tabular-nums">
                      {formatCompactNumber(activeInstrument.volume24h)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <CandlestickChart
            symbol={selectedSymbol}
            candles={candlesQuery.data ?? []}
            priceScale={activeInstrument?.priceScale ?? 2}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            simulatorStatus={simulator?.status}
            loading={candlesQuery.isLoading}
            error={candlesQuery.isError ? 'Failed to load synthetic candles.' : null}
            onRetry={() => void candlesQuery.refetch()}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <OrderBookPanel
              snapshot={orderBookQuery.data}
              priceScale={activeInstrument?.priceScale ?? 2}
              quantityScale={activeInstrument?.quantityScale ?? 0}
              loading={orderBookQuery.isLoading}
              error={orderBookQuery.isError ? 'Failed to load order book.' : null}
              onSelectPrice={(price) => setSuggestedPrice(price)}
              onRetry={() => void orderBookQuery.refetch()}
            />
            <RecentTradesPanel
              trades={marketTradesQuery.data ?? []}
              priceScale={activeInstrument?.priceScale ?? 2}
              quantityScale={activeInstrument?.quantityScale ?? 0}
              loading={marketTradesQuery.isLoading}
            />
          </div>
        </div>

        {/* Right Order Entry Rail */}
        <div className="lg:col-span-3 space-y-4">
          {activeInstrument ? (
            <OrderEntryPanel
              instrument={activeInstrument}
              orderBook={orderBookQuery.data}
              portfolio={portfolio}
              suggestedPrice={suggestedPrice}
            />
          ) : (
            <Skeleton className="h-96 w-full" />
          )}

          {/* Open Positions Compact Card */}
          <Card title="Open Positions" bodyClassName="p-0">
            {openPositions.length === 0 ? (
              <div className="p-3 text-xs text-ink-muted">
                No open holdings yet. Submit a simulated buy order to open a position.
              </div>
            ) : (
              <div className="divide-y divide-border/50 text-xs">
                {openPositions.map((pos) => (
                  <button
                    key={pos.symbol}
                    type="button"
                    onClick={() => onSelectSymbol(pos.symbol)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-surface-elevated"
                  >
                    <div>
                      <div className="font-mono font-semibold">{pos.symbol}</div>
                      <div className="text-[11px] text-ink-muted font-mono tabular-nums">
                        {formatQuantity(pos.quantity, 0)} sh @ {formatPrice(pos.averageCostBasis, 2)}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div>{formatCurrency(pos.marketValue)}</div>
                      <div className={pos.unrealizedPnl >= 0 ? 'text-gain text-[11px]' : 'text-loss text-[11px]'}>
                        {formatCurrency(pos.unrealizedPnl)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Bottom Recent Orders Table */}
      <Card title="Recent Order Activity" subtitle="Authoritative Bantler Core order lifecycle" bodyClassName="p-0">
        {recentOrders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No simulated orders submitted"
              description="Use the Order Entry ticket to place a limit or market order on any synthetic instrument."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Symbol</th>
                  <th className="px-4 py-2.5 font-medium">Side / Type</th>
                  <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                  <th className="px-4 py-2.5 font-medium text-right">Filled</th>
                  <th className="px-4 py-2.5 font-medium text-right">Price</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-surface-elevated/40">
                    <td className="px-4 py-2 font-mono text-ink-muted whitespace-nowrap">
                      {formatTimestamp(order.createdAt)}
                    </td>
                    <td className="px-4 py-2 font-mono font-semibold">{order.symbol}</td>
                    <td className="px-4 py-2">
                      <span className={order.side === 'BUY' ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                        {order.side}
                      </span>{' '}
                      <span className="text-ink-muted">{order.orderType}</span>
                    </td>
                    <td className="px-4 py-2 font-mono tabular-nums text-right">
                      {formatQuantity(order.quantity, 0)}
                    </td>
                    <td className="px-4 py-2 font-mono tabular-nums text-right">
                      {formatQuantity(order.filledQuantity, 0)}
                    </td>
                    <td className="px-4 py-2 font-mono tabular-nums text-right">
                      {order.averageFillPrice
                        ? formatPrice(order.averageFillPrice, 2)
                        : order.limitPrice
                          ? formatPrice(order.limitPrice, 2)
                          : 'MKT'}
                    </td>
                    <td className="px-4 py-2">
                      <Badge tone={orderStatusTone(order.status)}>{order.status}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {(order.status === 'NEW' || order.status === 'PARTIALLY_FILLED') && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setOrderToCancel(order)}
                        >
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(orderToCancel)}
        title="Cancel Active Order"
        onClose={() => setOrderToCancel(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOrderToCancel(null)}>
              Keep Order
            </Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() => orderToCancel && cancelMutation.mutate(orderToCancel.id)}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        {orderToCancel && (
          <p className="text-xs leading-relaxed">
            Cancel remaining <strong className="font-mono">{orderToCancel.remainingQuantity}</strong> shares of{' '}
            <strong className="font-mono">{orderToCancel.symbol}</strong> ({orderToCancel.side})? Any prior partial fills remain settled and immutable.
          </p>
        )}
      </Modal>
    </div>
  );
}
