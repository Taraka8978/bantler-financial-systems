import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpDown, Search, Star } from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatPrice } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PriceChange } from '@/components/ui/PriceChange';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';

type SortKey = 'symbol' | 'lastPrice' | 'changePct' | 'volume24h';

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

export function MarketsExplorerPage({
  onSelectForTrade,
  onOpenDetail,
}: {
  onSelectForTrade: (symbol: string) => void;
  onOpenDetail: (symbol: string) => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('All');
  const [assetClass, setAssetClass] = useState('All');
  const [sortKey, setSortKey] = useState<SortKey>('symbol');
  const [sortAsc, setSortAsc] = useState(true);

  const instrumentsQuery = useQuery({
    queryKey: ['instruments'],
    queryFn: () => api.listInstruments(),
    refetchInterval: 5000,
  });

  const watchlistsQuery = useQuery({
    queryKey: ['watchlists'],
    queryFn: () => api.listWatchlists(),
  });

  const toggleWatchlist = useMutation({
    mutationFn: ({ watchlistId, symbol, inList }: { watchlistId: string; symbol: string; inList: boolean }) =>
      inList ? api.removeWatchlistSymbol(watchlistId, symbol) : api.addWatchlistSymbol(watchlistId, symbol),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlists'] });
    },
  });

  const instruments = instrumentsQuery.data ?? [];
  const primaryWatchlist = watchlistsQuery.data?.[0];
  const watchedSet = new Set((primaryWatchlist?.items ?? []).map((i) => i.symbol));

  const sectors = useMemo(
    () => ['All', ...Array.from(new Set(instruments.map((i) => i.sector))).sort()],
    [instruments],
  );
  const assetClasses = useMemo(
    () => ['All', ...Array.from(new Set(instruments.map((i) => i.assetClass))).sort()],
    [instruments],
  );

  const highlights = useMemo(() => {
    if (instruments.length === 0) return [];
    const benchmark = instruments.find((i) => i.symbol === 'BTLX') ?? instruments[0];
    const topGainer = [...instruments].sort((a, b) => b.changePct - a.changePct)[0];
    const topVolume = [...instruments].sort((a, b) => b.volume24h - a.volume24h)[0];
    const tightestSpread = [...instruments].sort((a, b) => a.baseSpreadBps - b.baseSpreadBps)[0];
    return [
      {
        label: 'Synthetic Index',
        inst: benchmark,
        metric: formatPrice(benchmark.lastPrice, benchmark.priceScale),
      },
      {
        label: 'Top Session Gainer',
        inst: topGainer,
        metric: formatPrice(topGainer.lastPrice, topGainer.priceScale),
      },
      {
        label: 'Highest 24h Volume',
        inst: topVolume,
        metric: `${formatCompactNumber(topVolume.volume24h)} vol`,
      },
      {
        label: 'Tightest Spread',
        inst: tightestSpread,
        metric: `${tightestSpread.baseSpreadBps.toFixed(1)} bps`,
      },
    ];
  }, [instruments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = instruments.filter((i) => {
      const matchesQ =
        !q ||
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q);
      const matchesSector = sector === 'All' || i.sector === sector;
      const matchesClass = assetClass === 'All' || i.assetClass === assetClass;
      return matchesQ && matchesSector && matchesClass;
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'symbol') cmp = a.symbol.localeCompare(b.symbol);
      else cmp = a[sortKey] - b[sortKey];
      return sortAsc ? cmp : -cmp;
    });
  }, [instruments, search, sector, assetClass, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'symbol');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Bantler Market Screener</h1>
          <p className="text-xs text-ink-secondary">
            Filter synthetic instruments by sector, asset class, session return, and liquidity before launching Supercharts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-ink-muted">
            {filtered.length} / {instruments.length} instruments
          </span>
          <Badge tone="accent">Explicitly Simulated Synthetic Feed</Badge>
        </div>
      </div>

      {highlights.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {highlights.map((h) => (
            <button
              key={h.label}
              type="button"
              onClick={() => onOpenDetail(h.inst.symbol)}
              className="rounded-md border border-border bg-surface px-3.5 py-3 text-left hover:border-border-strong hover:bg-surface-elevated/40 transition-colors"
            >
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">{h.label}</div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="font-mono text-sm font-semibold text-ink-primary">{h.inst.symbol}</span>
                <span className="font-mono tabular-nums text-sm font-semibold">
                  {h.metric}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-[11px] text-ink-muted truncate">{h.inst.sector}</span>
                <PriceChange
                  change={h.inst.change}
                  changePct={h.inst.changePct}
                  priceScale={h.inst.priceScale}
                  compact
                />
              </div>
            </button>
          ))}
        </div>
      )}

      <Card>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sector quick filters">
            {sectors.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSector(s)}
                className={clsx(
                  'px-2.5 py-1 rounded-sm text-xs font-medium transition-colors',
                  sector === s
                    ? 'bg-accent/15 text-accent border border-accent/40'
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
              <option value="symbol">Symbol (A-Z)</option>
              <option value="changePct">Session Move (%)</option>
              <option value="volume24h">24h Volume</option>
              <option value="lastPrice">Last Price</option>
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

      <Card bodyClassName="p-0">
        {instrumentsQuery.isError ? (
          <div className="p-4">
            <ErrorBanner message="Failed to load markets." onRetry={() => void instrumentsQuery.refetch()} />
          </div>
        ) : instrumentsQuery.isLoading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching instruments"
              description="Try clearing your search query or sector filter."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Watch</th>
                  <th className="px-4 py-3 font-medium">
                    <button type="button" onClick={() => handleSort('symbol')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                      Instrument <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">Sector</th>
                  <th className="px-4 py-3 font-medium text-right">
                    <button type="button" onClick={() => handleSort('lastPrice')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                      Last Price <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium text-right">
                    <button type="button" onClick={() => handleSort('changePct')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                      Session Move <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium text-right">
                    <button type="button" onClick={() => handleSort('volume24h')} className="inline-flex items-center gap-1 uppercase hover:text-ink-primary">
                      24h Vol <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium text-right">Tick / Lot</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((inst) => {
                  const inList = watchedSet.has(inst.symbol);
                  return (
                    <tr key={inst.symbol} className="hover:bg-surface-elevated/40">
                      <td className="px-4 py-3">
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
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(inst.symbol)}
                          className="text-left group"
                        >
                          <div className="font-mono font-semibold text-ink-primary group-hover:text-accent">
                            {inst.symbol}
                          </div>
                          <div className="text-[11px] text-ink-secondary">{inst.name}</div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">{inst.sector}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold">
                        {formatPrice(inst.lastPrice, inst.priceScale)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <PriceChange
                          change={inst.change}
                          changePct={inst.changePct}
                          priceScale={inst.priceScale}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-right text-ink-secondary">
                        {formatCompactNumber(inst.volume24h)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-right text-ink-muted">
                        {inst.tickSize} / {inst.lotSize}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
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
  );
}
