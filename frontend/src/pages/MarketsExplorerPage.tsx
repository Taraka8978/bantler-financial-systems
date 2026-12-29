import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Flame,
  Layers,
  Radio,
  Search,
  Star,
  Zap,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatCurrency, formatPrice, formatQuantity, formatSignedPct } from '@/lib/format';
import type { MarketStreamStatus } from '@/lib/useMarketStream';
import type { FlowSignal, InstrumentFlowRow } from '@/types/api';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Badge, simulatorStatusTone, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PriceChange } from '@/components/ui/PriceChange';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { OrderBookPanel } from '@/components/trading/OrderBookPanel';

type SortKey =
  | 'symbol'
  | 'flowScore'
  | 'netMoneyFlowNotional'
  | 'moneyFlowIndex'
  | 'bookImbalancePct'
  | 'changePct'
  | 'volume24h'
  | 'lastPrice';

type RadarFilter = 'ALL' | 'ACCUMULATION' | 'DISTRIBUTION' | 'HIGH_RVOL' | 'TIGHT_SPREAD';

function formatAssetClass(value: string): string {
  switch (value) {
    case 'SYNTHETIC_EQUITY':
      return 'Synthetic Equity';
    case 'SYNTHETIC_INDEX':
      return 'Synthetic Index';
    case 'SYNTHETIC_RATES':
      return 'Synthetic Rates';
    default:
      return value
        .toLowerCase()
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
  }
}

function flowSignalBadge(signal: FlowSignal): { label: string; tone: BadgeTone } {
  switch (signal) {
    case 'ACCUMULATION':
      return { label: 'Accumulation', tone: 'gain' };
    case 'BID_PRESSURE':
      return { label: 'Bid Pressure', tone: 'gain' };
    case 'DISTRIBUTION':
      return { label: 'Distribution', tone: 'loss' };
    case 'ASK_PRESSURE':
      return { label: 'Ask Pressure', tone: 'loss' };
    default:
      return { label: 'Balanced', tone: 'neutral' };
  }
}

export function MarketsExplorerPage({
  onSelectForTrade,
  onOpenDetail,
  streamStatus = 'POLLING',
}: {
  onSelectForTrade: (symbol: string) => void;
  onOpenDetail: (symbol: string) => void;
  streamStatus?: MarketStreamStatus;
}) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('All');
  const [assetClass, setAssetClass] = useState('All');
  const [radar, setRadar] = useState<RadarFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('flowScore');
  const [sortAsc, setSortAsc] = useState(false);
  const [focusedSymbol, setFocusedSymbol] = useState('BTLX');

  const flowQuery = useQuery({
    queryKey: ['market-flow'],
    queryFn: () => api.getMarketFlow(),
    refetchInterval: 4000,
  });

  const watchlistsQuery = useQuery({
    queryKey: ['watchlists'],
    queryFn: () => api.listWatchlists(),
  });

  const focusedBookQuery = useQuery({
    queryKey: ['orderbook', focusedSymbol],
    queryFn: () => api.getOrderBook(focusedSymbol, 8),
    refetchInterval: 3000,
  });

  const toggleWatchlist = useMutation({
    mutationFn: ({ watchlistId, symbol, inList }: { watchlistId: string; symbol: string; inList: boolean }) =>
      inList ? api.removeWatchlistSymbol(watchlistId, symbol) : api.addWatchlistSymbol(watchlistId, symbol),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlists'] });
    },
  });

  const flow = flowQuery.data;
  const rows: InstrumentFlowRow[] = flow?.instruments ?? [];
  const sectorSummaries = flow?.sectors ?? [];
  const recentExecutions = flow?.recentExecutions ?? [];
  const primaryWatchlist = watchlistsQuery.data?.[0];
  const watchedSet = new Set((primaryWatchlist?.items ?? []).map((i) => i.symbol));

  const sectors = useMemo(
    () => ['All', ...Array.from(new Set(rows.map((i) => i.sector))).sort()],
    [rows],
  );
  const assetClasses = useMemo(
    () => ['All', ...Array.from(new Set(rows.map((i) => i.assetClass))).sort()],
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((i) => {
      const matchesQ =
        !q ||
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q);
      const matchesSector = sector === 'All' || i.sector === sector;
      const matchesClass = assetClass === 'All' || i.assetClass === assetClass;
      const matchesRadar =
        radar === 'ALL'
          ? true
          : radar === 'ACCUMULATION'
            ? i.flowSignal === 'ACCUMULATION' || i.flowSignal === 'BID_PRESSURE'
            : radar === 'DISTRIBUTION'
              ? i.flowSignal === 'DISTRIBUTION' || i.flowSignal === 'ASK_PRESSURE'
              : radar === 'HIGH_RVOL'
                ? i.rvol >= 1.15
                : i.spreadBps > 0 && i.spreadBps <= 15;
      return matchesQ && matchesSector && matchesClass && matchesRadar;
    });
    return [...list].sort((a, b) => {
      const cmp = sortKey === 'symbol' ? a.symbol.localeCompare(b.symbol) : a[sortKey] - b[sortKey];
      return sortAsc ? cmp : -cmp;
    });
  }, [rows, search, sector, assetClass, radar, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'symbol');
    }
  };

  const focusedRow = rows.find((r) => r.symbol === focusedSymbol) ?? rows[0];

  const totalBookNotional = (flow?.totalBidNotional ?? 0) + (flow?.totalAskNotional ?? 0);
  const marketBidPct =
    totalBookNotional > 0 ? Math.round(((flow?.totalBidNotional ?? 0) / totalBookNotional) * 100) : 50;

  return (
    <div className="space-y-4">
      {/* Live Phoenix-Style Screener Header & Telemetry Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-semibold tracking-tight">Bantler Market Screener</h1>
            <span
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-mono font-medium',
                streamStatus === 'LIVE'
                  ? 'border-gain/40 bg-gain-soft text-gain'
                  : 'border-border bg-surface text-ink-secondary',
              )}
            >
              <Radio className={clsx('h-3 w-3', streamStatus === 'LIVE' && 'animate-pulse')} />
              {streamStatus === 'LIVE' ? 'LIVE SSE STREAM' : 'POLLING FALLBACK'}
            </span>
            {flow && (
              <Badge tone={simulatorStatusTone(flow.simulatorStatus)}>
                Sim {flow.simulatorStatus} • Tick #{flow.tickCount}
              </Badge>
            )}
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Real-time order-book depth imbalance, intraday capital flow (MFI-14 &amp; RVOL), and live Bantler Core matching executions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-md border border-border bg-surface shadow-card px-3 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">Net Market Flow</div>
            <div
              className={clsx(
                'font-mono tabular-nums font-semibold',
                (flow?.netMarketFlowNotional ?? 0) >= 0 ? 'text-gain' : 'text-loss',
              )}
            >
              {flow ? formatCurrency(flow.netMarketFlowNotional) : '—'}
            </div>
          </div>
          <div className="rounded-md border border-border bg-surface shadow-card px-3 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">Book Bid / Ask Ratio</div>
            <div className="font-mono tabular-nums font-semibold">
              <span className="text-gain">{marketBidPct}%</span>
              <span className="text-ink-muted mx-1">/</span>
              <span className="text-loss">{100 - marketBidPct}%</span>
            </div>
          </div>
          <Badge tone="accent">Explicitly Simulated Feed</Badge>
        </div>
      </div>

      {/* Sector Money Flow Heatmap Cards */}
      {sectorSummaries.length > 0 && (
        <section aria-label="Sector money flow overview" className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-accent" />
              Sector Capital Flow Heatmap
            </span>
            {sector !== 'All' && (
              <button
                type="button"
                onClick={() => setSector('All')}
                className="text-accent hover:underline font-medium"
              >
                Clear Sector Filter ({sector})
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
            {sectorSummaries.map((sec) => {
              const active = sector === sec.sector;
              const positiveFlow = sec.netMoneyFlowNotional >= 0;
              return (
                <button
                  key={sec.sector}
                  type="button"
                  onClick={() => setSector(active ? 'All' : sec.sector)}
                  className={clsx(
                    'rounded-md border bg-surface shadow-card px-3 py-2.5 text-left transition-all',
                    active
                      ? 'border-accent ring-1 ring-accent/40'
                      : 'border-border hover:border-border-strong',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-ink-primary truncate">{sec.sector}</span>
                    {positiveFlow ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-gain shrink-0" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 text-loss shrink-0" />
                    )}
                  </div>
                  <div
                    className={clsx(
                      'font-mono tabular-nums text-xs font-semibold mt-1',
                      positiveFlow ? 'text-gain' : 'text-loss',
                    )}
                  >
                    {formatCompactNumber(sec.netMoneyFlowNotional)}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-ink-muted mt-1">
                    <span>{sec.leaderSymbol}</span>
                    <span className={sec.avgChangePct >= 0 ? 'text-gain' : 'text-loss'}>
                      {formatSignedPct(sec.avgChangePct)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Smart Scanner Radars + Sector & Sort Filters */}
      <Card>
        <div className="space-y-3">
          {/* Smart Money Flow Radar Modes */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Screener radar filters">
            {(
              [
                { id: 'ALL', label: `All (${rows.length})`, icon: Activity },
                { id: 'ACCUMULATION', label: 'Accumulation / Bid Flow', icon: ArrowUpRight },
                { id: 'DISTRIBUTION', label: 'Distribution / Ask Flow', icon: ArrowDownRight },
                { id: 'HIGH_RVOL', label: 'Volume Surge (RVOL ≥ 1.15x)', icon: Flame },
                { id: 'TIGHT_SPREAD', label: 'Tight Book (≤ 15 bps)', icon: Zap },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = radar === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRadar(item.id)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-medium transition-colors',
                    active
                      ? 'bg-accent text-accent-ink shadow-sm'
                      : 'bg-canvas text-ink-secondary border border-border hover:text-ink-primary hover:border-border-strong',
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Sector Quick Pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sector quick filters">
            {sectors.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSector(s)}
                className={clsx(
                  'px-2.5 py-1 rounded-sm text-xs font-medium transition-colors',
                  sector === s
                    ? 'bg-accent-soft text-accent border border-accent/40'
                    : 'bg-canvas text-ink-secondary border border-border hover:text-ink-primary hover:border-border-strong',
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Input
                label="Search Instruments"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Symbol, name, or sector..."
                className="pl-8"
              />
              <Search className="h-3.5 w-3.5 text-ink-muted absolute left-2.5 top-[34px]" />
            </div>
            <Select
              label="Sort Order"
              value={sortKey}
              onChange={(e) => handleSort(e.target.value as SortKey)}
            >
              <option value="flowScore">Flow Score (Strongest)</option>
              <option value="netMoneyFlowNotional">Net Money Flow ($)</option>
              <option value="moneyFlowIndex">MFI (14)</option>
              <option value="bookImbalancePct">Order Book Imbalance (%)</option>
              <option value="changePct">Session Move (%)</option>
              <option value="volume24h">24h Volume</option>
              <option value="lastPrice">Last Price</option>
              <option value="symbol">Symbol (A-Z)</option>
            </Select>
            <Select label="Asset Class" value={assetClass} onChange={(e) => setAssetClass(e.target.value)}>
              {assetClasses.map((ac) => (
                <option key={ac} value={ac}>
                  {ac === 'All' ? 'All Asset Classes' : formatAssetClass(ac)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Main Split: Screener Table (8 cols) + Live Order Book & Global Matching Tape (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 min-w-0">
          <Card
            title="Live Money Flow & Order-Book Scanner"
            subtitle={`Showing ${filtered.length} of ${rows.length} synthetic instruments • Click any row to inspect depth`}
            bodyClassName="p-0"
          >
            {flowQuery.isError ? (
              <div className="p-4">
                <ErrorBanner message="Failed to load live market flow." onRetry={() => void flowQuery.refetch()} />
              </div>
            ) : flowQuery.isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No matching instruments"
                  description="Try clearing your search query, sector, or radar filter."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-canvas/60 text-[10px] uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Watch</th>
                      <th className="px-3 py-2.5 font-medium">
                        <button type="button" onClick={() => handleSort('symbol')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                          Instrument <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 font-medium text-right">
                        <button type="button" onClick={() => handleSort('lastPrice')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                          Price <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 font-medium text-right">Bid / Ask</th>
                      <th className="px-3 py-2.5 font-medium">
                        <button type="button" onClick={() => handleSort('bookImbalancePct')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                          Book Imbalance <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 font-medium text-right">
                        <button type="button" onClick={() => handleSort('moneyFlowIndex')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                          MFI / RVOL <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 font-medium text-right">
                        <button type="button" onClick={() => handleSort('netMoneyFlowNotional')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                          Net Flow / Signal <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {filtered.map((inst) => {
                      const inList = watchedSet.has(inst.symbol);
                      const isFocused = focusedRow?.symbol === inst.symbol;
                      const sig = flowSignalBadge(inst.flowSignal);
                      const bidShare = Math.min(92, Math.max(8, Math.round((inst.bookImbalancePct + 100) / 2)));
                      return (
                        <tr
                          key={inst.symbol}
                          onClick={() => setFocusedSymbol(inst.symbol)}
                          className={clsx(
                            'cursor-pointer transition-colors border-l-2',
                            isFocused
                              ? 'bg-accent-soft border-l-accent'
                              : 'border-l-transparent hover:bg-surface-elevated/50',
                          )}
                        >
                          <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                            {primaryWatchlist && (
                              <button
                                type="button"
                                aria-label={inList ? `Remove ${inst.symbol} from watchlist` : `Add ${inst.symbol} to watchlist`}
                                onClick={() =>
                                  toggleWatchlist.mutate({
                                    watchlistId: primaryWatchlist.id,
                                    symbol: inst.symbol,
                                    inList,
                                  })
                                }
                                className={clsx(
                                  'p-1 rounded-sm transition-colors',
                                  inList ? 'text-accent' : 'text-ink-muted hover:text-accent',
                                )}
                              >
                                <Star className={clsx('h-4 w-4', inList && 'fill-current')} />
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-semibold text-ink-primary">{inst.symbol}</div>
                            <div className="text-[11px] text-ink-muted truncate max-w-[165px]">
                              {inst.sector}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            <div className="font-semibold">{formatPrice(inst.lastPrice, inst.priceScale)}</div>
                            <PriceChange change={inst.change} changePct={inst.changePct} priceScale={inst.priceScale} compact />
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                            <div>
                              <span className="text-gain">{inst.bestBid !== null ? formatPrice(inst.bestBid, inst.priceScale) : '—'}</span>
                              <span className="text-ink-muted mx-1">/</span>
                              <span className="text-loss">{inst.bestAsk !== null ? formatPrice(inst.bestAsk, inst.priceScale) : '—'}</span>
                            </div>
                            <div className="text-[10px] text-ink-muted">{inst.spreadBps.toFixed(1)} bps</div>
                          </td>
                          <td className="px-3 py-2.5 min-w-[128px]">
                            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums mb-1">
                              <span className={inst.bookImbalancePct >= 0 ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                                {inst.bookImbalancePct >= 0 ? '+' : ''}
                                {inst.bookImbalancePct.toFixed(1)}%
                              </span>
                              <span className="text-ink-muted">{inst.restingOrderCount} ord</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-elevated">
                              <div className="bg-gain" style={{ width: `${bidShare}%` }} />
                              <div className="bg-loss" style={{ width: `${100 - bidShare}%` }} />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            <div
                              className={clsx(
                                'font-semibold',
                                inst.moneyFlowIndex >= 60 ? 'text-gain' : inst.moneyFlowIndex <= 40 ? 'text-loss' : 'text-ink-primary',
                              )}
                            >
                              {inst.moneyFlowIndex.toFixed(1)}
                            </div>
                            <div className="text-[10px] text-ink-muted whitespace-nowrap">{inst.rvol.toFixed(2)}x RVOL</div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div
                              className={clsx(
                                'font-mono tabular-nums font-semibold',
                                inst.netMoneyFlowNotional >= 0 ? 'text-gain' : 'text-loss',
                              )}
                            >
                              {inst.netMoneyFlowNotional >= 0 ? '+' : ''}
                              {formatCompactNumber(inst.netMoneyFlowNotional)}
                            </div>
                            <Badge tone={sig.tone} className="mt-0.5 text-[10px] px-1.5 py-0">
                              {sig.label}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              <Button variant="secondary" size="sm" onClick={() => onOpenDetail(inst.symbol)}>
                                Inspect
                              </Button>
                              <Button size="sm" onClick={() => onSelectForTrade(inst.symbol)}>
                                Trade
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Right Live Matching Dock: Selected Book Depth + Real-Time Global Executions */}
        <div className="xl:col-span-4 space-y-4">
          {focusedRow && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <div className="text-xs font-semibold text-ink-primary">
                  Focused Depth: <span className="font-mono text-accent">{focusedRow.symbol}</span>
                </div>
                <Button size="sm" onClick={() => onSelectForTrade(focusedRow.symbol)}>
                  Open in Terminal
                </Button>
              </div>
              <OrderBookPanel
                snapshot={focusedBookQuery.data}
                priceScale={focusedRow.priceScale}
                quantityScale={focusedRow.quantityScale}
                loading={focusedBookQuery.isLoading}
              />
            </div>
          )}

          <Card
            title="Live Order Matching Feed"
            subtitle="Authoritative Bantler Core executions across all instruments"
            bodyClassName="p-0"
          >
            {recentExecutions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Waiting for matching executions"
                  description="Matched market and limit executions across all Bantler Core order books stream here live."
                />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto text-xs font-mono tabular-nums">
                <div className="grid grid-cols-4 px-3 py-1.5 text-[10px] font-sans font-semibold uppercase tracking-wider text-ink-muted border-b border-border sticky top-0 bg-surface">
                  <span>Symbol</span>
                  <span className="text-right">Price</span>
                  <span className="text-right">Size</span>
                  <span className="text-right">Time</span>
                </div>
                <div className="divide-y divide-border/40">
                  {recentExecutions.map((ex) => (
                    <button
                      key={ex.tradeId}
                      type="button"
                      onClick={() => setFocusedSymbol(ex.symbol)}
                      className="w-full grid grid-cols-4 px-3 py-1.5 text-left hover:bg-surface-elevated/60 transition-colors"
                    >
                      <span className="font-semibold text-ink-primary">
                        {ex.symbol}{' '}
                        <span className={ex.takerSide === 'BUY' ? 'text-gain text-[10px]' : 'text-loss text-[10px]'}>
                          {ex.takerSide === 'BUY' ? 'B' : 'S'}
                        </span>
                      </span>
                      <span className={clsx('text-right', ex.takerSide === 'BUY' ? 'text-gain' : 'text-loss')}>
                        {formatPrice(ex.price, 2)}
                      </span>
                      <span className="text-right text-ink-primary">{formatQuantity(ex.quantity, 0)}</span>
                      <span className="text-right text-ink-muted">
                        {new Date(ex.executedAt).toLocaleTimeString('en-US', {
                          hour12: false,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
