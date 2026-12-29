import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Magnet,
  Maximize2,
  Minimize2,
  Radio,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api, ApiClientError } from '@/lib/apiClient';
import type { MarketStreamStatus } from '@/lib/useMarketStream';
import {
  formatCompactNumber,
  formatCurrency,
  formatPrice,
  formatQuantity,
  formatTimestamp,
} from '@/lib/format';
import { Badge, orderStatusTone, simulatorStatusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PriceChange } from '@/components/ui/PriceChange';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/ToastProvider';
import {
  CandlestickChart,
  type ChartStyleType,
  type IndicatorToggles,
  type SuperchartHandle,
} from '@/components/charts/CandlestickChart';
import { WatchlistSidebar } from '@/components/trading/WatchlistSidebar';
import { OrderBookPanel } from '@/components/trading/OrderBookPanel';
import { OrderEntryPanel } from '@/components/trading/OrderEntryPanel';
import { RecentTradesPanel } from '@/components/trading/RecentTradesPanel';
import type { Order, OrderSide } from '@/types/api';

type BottomDockTab = 'orders' | 'open' | 'positions' | 'trades';

export function DashboardPage({
  selectedSymbol,
  onSelectSymbol,
  onOpenInstrumentDetail,
  onOpenSymbolSearch,
  streamStatus = 'POLLING',
}: {
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onOpenInstrumentDetail: (symbol: string) => void;
  onOpenSymbolSearch?: () => void;
  streamStatus?: MarketStreamStatus;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const chartRef = useRef<SuperchartHandle | null>(null);

  const [timeframe, setTimeframe] = useState('1m');
  const [chartStyle, setChartStyle] = useState<ChartStyleType>('candles');
  const [indicators, setIndicators] = useState<IndicatorToggles>({
    sma20: true,
    ema9: false,
    bollinger: false,
  });
  const [magnetMode, setMagnetMode] = useState(true);
  const [suggestedPrice, setSuggestedPrice] = useState<number | null>(null);
  const [orderIntent, setOrderIntent] = useState<{
    side: OrderSide;
    quantity?: number;
    nonce: number;
  } | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [mobileMarketsOpen, setMobileMarketsOpen] = useState(false);
  const [bottomTab, setBottomTab] = useState<BottomDockTab>('orders');
  const [bottomExpanded, setBottomExpanded] = useState(false);
  const [bottomCollapsed, setBottomCollapsed] = useState(false);

  const instrumentsQuery = useQuery({
    queryKey: ['instruments'],
    queryFn: () => api.listInstruments(),
    refetchInterval: 4000,
  });

  const marketFlowQuery = useQuery({
    queryKey: ['market-flow'],
    queryFn: () => api.getMarketFlow(),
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
    queryFn: () => api.listOrders({ page: 0, size: 15 }),
    refetchInterval: 4000,
  });

  const tradesQuery = useQuery({
    queryKey: ['trades', 'recent'],
    queryFn: () => api.listTrades({ page: 0, size: 15 }),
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
  const activeFlow = (marketFlowQuery.data?.instruments ?? []).find(
    (f) => f.symbol === (activeInstrument?.symbol ?? selectedSymbol),
  );
  const portfolio = portfolioQuery.data;
  const simulator = simulatorQuery.data;
  const recentOrders = ordersQuery.data?.content ?? [];
  const openOrders = recentOrders.filter(
    (o) => o.status === 'NEW' || o.status === 'PARTIALLY_FILLED',
  );
  const recentTrades = tradesQuery.data?.content ?? [];
  const openPositions = (portfolio?.positions ?? []).filter((p) => p.quantity > 0);

  return (
    <div className="space-y-3">
      {/* Unified TradingView Instrument + Portfolio Telemetry Bar */}
      <div className="rounded-md border border-border bg-surface shadow-card px-3.5 py-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Left: Symbol Picker + OHLC Stats */}
        {instrumentsQuery.isError ? (
          <ErrorBanner
            message="Unable to load instruments from Bantler Core."
            onRetry={() => void instrumentsQuery.refetch()}
          />
        ) : !activeInstrument ? (
          <Skeleton className="h-10 w-full xl:w-96" />
        ) : (
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => onOpenSymbolSearch?.()}
                className="inline-flex items-center gap-2 rounded-sm border border-border-strong bg-canvas hover:border-accent px-2.5 py-1.5 text-left transition-colors"
              >
                <Search className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="font-mono text-sm font-bold text-ink-primary">
                  {activeInstrument.symbol}
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-ink-primary truncate">
                    {activeInstrument.name}
                  </span>
                  <Badge tone="accent">Simulated</Badge>
                  <button
                    type="button"
                    onClick={() => onOpenInstrumentDetail(activeInstrument.symbol)}
                    className="hidden sm:inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-accent transition-colors"
                    title="Open instrument details"
                  >
                    Specs <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
                <div className="text-[11px] text-ink-muted truncate">
                  {activeInstrument.sector} • Tick {activeInstrument.tickSize} • Lot {activeInstrument.lotSize}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 pl-0 sm:pl-4 sm:border-l border-border">
              <div>
                <div className="font-mono tabular-nums text-lg font-bold leading-tight">
                  {formatPrice(activeInstrument.lastPrice, activeInstrument.priceScale)}
                </div>
                <PriceChange
                  change={activeInstrument.change}
                  changePct={activeInstrument.changePct}
                  priceScale={activeInstrument.priceScale}
                  compact
                />
              </div>

              <div className="hidden sm:grid grid-cols-4 gap-3 text-xs">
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
                <div>
                  <div className="text-[10px] text-ink-muted uppercase">MFI / Flow</div>
                  <div
                    className={clsx(
                      'font-mono tabular-nums font-medium',
                      (activeFlow?.bookImbalancePct ?? 0) >= 0 ? 'text-gain' : 'text-loss',
                    )}
                  >
                    {activeFlow ? `${activeFlow.moneyFlowIndex.toFixed(0)} • ${activeFlow.bookImbalancePct >= 0 ? '+' : ''}${activeFlow.bookImbalancePct.toFixed(0)}%` : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right: Account Equity + Sim Status */}
        <div className="flex flex-wrap items-center gap-4 pt-2 xl:pt-0 border-t xl:border-t-0 xl:border-l border-border xl:pl-4">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-muted">
              <span>Portfolio Value</span>
              {portfolio && (
                <span
                  className={clsx(
                    'font-mono tabular-nums font-semibold',
                    portfolio.netReturnPct >= 0 ? 'text-gain' : 'text-loss',
                  )}
                >
                  ({portfolio.netReturnPct >= 0 ? '+' : ''}
                  {portfolio.netReturnPct.toFixed(2)}%)
                </span>
              )}
            </div>
            <div className="font-mono tabular-nums text-sm font-semibold">
              {portfolio ? formatCurrency(portfolio.totalPortfolioValue) : <Skeleton className="h-4 w-24 mt-0.5" />}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">Available Cash</div>
            <div className="font-mono tabular-nums text-sm font-semibold">
              {portfolio ? formatCurrency(portfolio.availableCash) : <Skeleton className="h-4 w-20 mt-0.5" />}
            </div>
          </div>

          <div className="hidden sm:block">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">Unrealized P&amp;L</div>
            <div
              className={clsx(
                'font-mono tabular-nums text-sm font-semibold',
                (portfolio?.totalUnrealizedPnl ?? 0) >= 0 ? 'text-gain' : 'text-loss',
              )}
            >
              {portfolio ? formatCurrency(portfolio.totalUnrealizedPnl) : <Skeleton className="h-4 w-16 mt-0.5" />}
            </div>
          </div>

          <div className="hidden md:block">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">Realized P&amp;L</div>
            <div
              className={clsx(
                'font-mono tabular-nums text-sm font-semibold',
                (portfolio?.totalRealizedPnl ?? 0) >= 0 ? 'text-gain' : 'text-loss',
              )}
            >
              {portfolio ? formatCurrency(portfolio.totalRealizedPnl) : <Skeleton className="h-4 w-16 mt-0.5" />}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto xl:ml-0">
            <span
              title={streamStatus === 'LIVE' ? 'Real-time Server-Sent Events stream connected' : 'Fallback polling active'}
              className={clsx(
                'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-mono',
                streamStatus === 'LIVE'
                  ? 'border-gain/40 bg-gain-soft text-gain'
                  : 'border-border bg-canvas text-ink-muted',
              )}
            >
              <Radio className={clsx('h-2.5 w-2.5', streamStatus === 'LIVE' && 'animate-pulse')} />
              {streamStatus}
            </span>
            {simulator ? (
              <Badge tone={simulatorStatusTone(simulator.status)}>{simulator.status}</Badge>
            ) : (
              <Skeleton className="h-5 w-16" />
            )}
            {simulator && (
              <span className="text-[11px] font-mono text-ink-muted">#{simulator.tickCount}</span>
            )}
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

      {/* Main TradingView Supercharts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left/Center: Tool Rail + Superchart + OrderBook & Tape */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-3 min-w-0">
          <div className="flex gap-2 items-stretch min-w-0">
            {/* Vertical Superchart Tool Rail (Desktop) */}
            <div
              className="hidden md:flex flex-col items-center gap-1.5 w-10 shrink-0 rounded-md border border-border bg-surface py-2"
              aria-label="Chart tool rail"
            >
              <button
                type="button"
                title="Toggle Crosshair Magnet"
                aria-label="Toggle crosshair magnet"
                onClick={() => setMagnetMode((m) => !m)}
                className={clsx(
                  'w-7 h-7 rounded-sm flex items-center justify-center transition-colors',
                  magnetMode
                    ? 'bg-accent/15 text-accent border border-accent/40'
                    : 'text-ink-muted hover:text-ink-primary hover:bg-surface-elevated',
                )}
              >
                <Magnet className="h-3.5 w-3.5" />
              </button>

              <div className="w-5 border-t border-border my-0.5" />

              <button
                type="button"
                title="Toggle 20-Period SMA"
                onClick={() => setIndicators((p) => ({ ...p, sma20: !p.sma20 }))}
                className={clsx(
                  'w-8 h-7 rounded-sm text-[10px] font-mono font-semibold transition-colors',
                  indicators.sma20
                    ? 'bg-accent/15 text-accent border border-accent/40'
                    : 'text-ink-muted hover:text-ink-primary hover:bg-surface-elevated',
                )}
              >
                SMA
              </button>
              <button
                type="button"
                title="Toggle 9-Period EMA"
                onClick={() => setIndicators((p) => ({ ...p, ema9: !p.ema9 }))}
                className={clsx(
                  'w-8 h-7 rounded-sm text-[10px] font-mono font-semibold transition-colors',
                  indicators.ema9
                    ? 'bg-sky-500/12 text-sky-600 dark:text-sky-300 border border-sky-500/40'
                    : 'text-ink-muted hover:text-ink-primary hover:bg-surface-elevated',
                )}
              >
                EMA
              </button>
              <button
                type="button"
                title="Toggle Bollinger Bands (20, 2)"
                onClick={() => setIndicators((p) => ({ ...p, bollinger: !p.bollinger }))}
                className={clsx(
                  'w-8 h-7 rounded-sm text-[10px] font-mono font-semibold transition-colors',
                  indicators.bollinger
                    ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border border-indigo-500/40'
                    : 'text-ink-muted hover:text-ink-primary hover:bg-surface-elevated',
                )}
              >
                BB
              </button>

              <div className="w-5 border-t border-border my-0.5" />

              <button
                type="button"
                title="Fit chart content to view"
                aria-label="Fit chart scale"
                onClick={() => chartRef.current?.fitContent()}
                className="w-7 h-7 rounded-sm flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-surface-elevated transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Save chart PNG snapshot"
                aria-label="Download chart snapshot"
                onClick={() => chartRef.current?.downloadSnapshot()}
                className="w-7 h-7 rounded-sm flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-surface-elevated transition-colors"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Interactive Superchart Canvas */}
            <div className="flex-1 min-w-0">
              <CandlestickChart
                ref={chartRef}
                symbol={selectedSymbol}
                candles={candlesQuery.data ?? []}
                priceScale={activeInstrument?.priceScale ?? 2}
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                simulatorStatus={simulator?.status}
                loading={candlesQuery.isLoading}
                error={candlesQuery.isError ? 'Failed to load synthetic candles.' : null}
                onRetry={() => void candlesQuery.refetch()}
                height={430}
                chartStyle={chartStyle}
                onChartStyleChange={setChartStyle}
                indicators={indicators}
                onIndicatorsChange={setIndicators}
                magnetMode={magnetMode}
                onMagnetModeChange={setMagnetMode}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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

        {/* Right Dock: Order Entry Ticket + Watchlist Panel */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-3">
          {activeInstrument ? (
            <OrderEntryPanel
              instrument={activeInstrument}
              orderBook={orderBookQuery.data}
              portfolio={portfolio}
              suggestedPrice={suggestedPrice}
              orderIntent={orderIntent}
            />
          ) : (
            <Skeleton className="h-96 w-full" />
          )}

          <div className="hidden lg:block">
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
        </div>
      </div>

      {/* Bottom TradingView-Style Account & Order Manager Dock */}
      <div className="rounded-md border border-border bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-canvas/50">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'orders', label: `All Orders (${recentOrders.length})` },
                { id: 'open', label: `Open Orders (${openOrders.length})` },
                { id: 'positions', label: `Positions (${openPositions.length})` },
                { id: 'trades', label: `Executed Trades (${recentTrades.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setBottomTab(tab.id);
                  setBottomCollapsed(false);
                }}
                className={clsx(
                  'px-2.5 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap',
                  bottomTab === tab.id
                    ? 'bg-surface-elevated text-ink-primary border border-border-strong'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {!bottomCollapsed && (
              <button
                type="button"
                onClick={() => setBottomExpanded((e) => !e)}
                title={bottomExpanded ? 'Compact dock height' : 'Expand dock height'}
                aria-label={bottomExpanded ? 'Compact dock height' : 'Expand dock height'}
                className="p-1 rounded-sm text-ink-muted hover:text-ink-primary hover:bg-surface-elevated"
              >
                {bottomExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBottomCollapsed((c) => !c)}
              title={bottomCollapsed ? 'Expand Account Manager' : 'Collapse Account Manager'}
              aria-label={bottomCollapsed ? 'Expand Account Manager' : 'Collapse Account Manager'}
              className="p-1 rounded-sm text-ink-muted hover:text-ink-primary hover:bg-surface-elevated"
            >
              {bottomCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {!bottomCollapsed && (
          <div className={clsx('overflow-auto', bottomExpanded ? 'max-h-[420px]' : 'max-h-[260px]')}>
            {(bottomTab === 'orders' || bottomTab === 'open') && (
              (() => {
                const rows = bottomTab === 'open' ? openOrders : recentOrders;
                if (rows.length === 0) {
                  return (
                    <div className="p-4">
                      <EmptyState
                        title={bottomTab === 'open' ? 'No open working orders' : 'No simulated orders submitted'}
                        description="Use the Order Entry ticket to place a limit or market order on any synthetic instrument."
                      />
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted sticky top-0">
                        <tr>
                          <th className="px-4 py-2 font-medium">Time</th>
                          <th className="px-4 py-2 font-medium">Symbol</th>
                          <th className="px-4 py-2 font-medium">Side / Type</th>
                          <th className="px-4 py-2 font-medium text-right">Qty</th>
                          <th className="px-4 py-2 font-medium text-right">Filled</th>
                          <th className="px-4 py-2 font-medium text-right">Price</th>
                          <th className="px-4 py-2 font-medium">Status</th>
                          <th className="px-4 py-2 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {rows.map((order) => (
                          <tr key={order.id} className="hover:bg-surface-elevated/40">
                            <td className="px-4 py-2 font-mono text-ink-muted whitespace-nowrap">
                              {formatTimestamp(order.createdAt)}
                            </td>
                            <td className="px-4 py-2 font-mono font-semibold">
                              <button
                                type="button"
                                onClick={() => onSelectSymbol(order.symbol)}
                                className="hover:text-accent"
                              >
                                {order.symbol}
                              </button>
                            </td>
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
                );
              })()
            )}

            {bottomTab === 'positions' && (
              openPositions.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No open holdings yet"
                    description="Submit a simulated buy order to open a paper position."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted sticky top-0">
                      <tr>
                        <th className="px-4 py-2 font-medium">Symbol</th>
                        <th className="px-4 py-2 font-medium text-right">Qty (Avail)</th>
                        <th className="px-4 py-2 font-medium text-right">Avg Cost</th>
                        <th className="px-4 py-2 font-medium text-right">Last Price</th>
                        <th className="px-4 py-2 font-medium text-right">Market Value</th>
                        <th className="px-4 py-2 font-medium text-right">Unrealized P&amp;L</th>
                        <th className="px-4 py-2 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {openPositions.map((pos) => (
                        <tr key={pos.symbol} className="hover:bg-surface-elevated/40">
                          <td className="px-4 py-2 font-mono font-semibold">
                            <button
                              type="button"
                              onClick={() => onSelectSymbol(pos.symbol)}
                              className="hover:text-accent"
                            >
                              {pos.symbol}
                            </button>
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatQuantity(pos.quantity, 0)} ({formatQuantity(pos.availableQuantity, 0)})
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatPrice(pos.averageCostBasis, 2)}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatPrice(pos.markPrice, 2)}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatCurrency(pos.marketValue)}
                          </td>
                          <td
                            className={clsx(
                              'px-4 py-2 font-mono tabular-nums text-right font-semibold',
                              pos.unrealizedPnl >= 0 ? 'text-gain' : 'text-loss',
                            )}
                          >
                            {formatCurrency(pos.unrealizedPnl)}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                onSelectSymbol(pos.symbol);
                                setOrderIntent({
                                  side: 'SELL',
                                  quantity: pos.availableQuantity,
                                  nonce: Date.now(),
                                });
                              }}
                            >
                              Close
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {bottomTab === 'trades' && (
              recentTrades.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No executed trades yet"
                    description="Matched simulated executions appear here with exact fill price and liquidity role."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted sticky top-0">
                      <tr>
                        <th className="px-4 py-2 font-medium">Executed</th>
                        <th className="px-4 py-2 font-medium">Symbol</th>
                        <th className="px-4 py-2 font-medium">Side</th>
                        <th className="px-4 py-2 font-medium text-right">Qty</th>
                        <th className="px-4 py-2 font-medium text-right">Price</th>
                        <th className="px-4 py-2 font-medium text-right">Notional</th>
                        <th className="px-4 py-2 font-medium">Order Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {recentTrades.map((trade) => (
                        <tr key={trade.id} className="hover:bg-surface-elevated/40">
                          <td className="px-4 py-2 font-mono text-ink-muted whitespace-nowrap">
                            {formatTimestamp(trade.executedAt)}
                          </td>
                          <td className="px-4 py-2 font-mono font-semibold">{trade.symbol}</td>
                          <td className="px-4 py-2">
                            <span className={trade.accountSide === 'BUY' ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                              {trade.accountSide}
                            </span>
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatQuantity(trade.quantity, 0)}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatPrice(trade.executionPrice, 2)}
                          </td>
                          <td className="px-4 py-2 font-mono tabular-nums text-right">
                            {formatCurrency(trade.notional)}
                          </td>
                          <td className="px-4 py-2 font-mono text-ink-muted">
                            {trade.orderId.slice(0, 8)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>
        )}
      </div>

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
