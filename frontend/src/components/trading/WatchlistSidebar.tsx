import { useState } from 'react';
import { Search, Star } from 'lucide-react';
import { clsx } from 'clsx';
import type { Instrument, Watchlist } from '@/types/api';
import { formatPrice, formatSignedPct } from '@/lib/format';
import { Card } from '@/components/ui/Card';

export function WatchlistSidebar({
  instruments,
  watchlists,
  selectedSymbol,
  onSelectSymbol,
  onToggleWatchlist,
}: {
  instruments: Instrument[];
  watchlists: Watchlist[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist?: (watchlistId: string, symbol: string, currentlyInList: boolean) => void;
}) {
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState<'watchlist' | 'all'>('watchlist');

  const primaryWatchlist = watchlists[0];
  const watchedSet = new Set((primaryWatchlist?.items ?? []).map((i) => i.symbol));

  const sourceList =
    tab === 'watchlist' && primaryWatchlist
      ? instruments.filter((i) => watchedSet.has(i.symbol))
      : instruments;

  const filtered = sourceList.filter((inst) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      inst.symbol.toLowerCase().includes(q) ||
      inst.name.toLowerCase().includes(q) ||
      inst.sector.toLowerCase().includes(q)
    );
  });

  return (
    <Card
      title="Markets"
      subtitle="Simulated Synthetic Feed"
      bodyClassName="p-0 flex flex-col"
      className="h-full"
    >
      <div className="p-2.5 border-b border-border space-y-2">
        <div className="grid grid-cols-2 gap-1 rounded-sm bg-canvas p-0.5 border border-border">
          <button
            type="button"
            onClick={() => setTab('watchlist')}
            className={clsx(
              'h-7 rounded-sm text-xs font-medium transition-colors',
              tab === 'watchlist' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary',
            )}
          >
            Watchlist ({watchedSet.size})
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={clsx(
              'h-7 rounded-sm text-xs font-medium transition-colors',
              tab === 'all' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary',
            )}
          >
            All ({instruments.length})
          </button>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-ink-muted absolute left-2.5 top-2.5" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search symbol or sector..."
            aria-label="Filter instruments"
            className="w-full h-8 rounded-sm border border-border bg-canvas pl-8 pr-2.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
        </div>
      </div>

      <div className="divide-y divide-border/50 overflow-y-auto max-h-[480px]">
        {filtered.length === 0 ? (
          <div className="p-4 text-xs text-ink-muted text-center">No matching instruments.</div>
        ) : (
          filtered.map((inst) => {
            const active = inst.symbol === selectedSymbol;
            const inWatchlist = watchedSet.has(inst.symbol);
            const up = inst.changePct >= 0;
            return (
              <div
                key={inst.symbol}
                className={clsx(
                  'flex items-center justify-between gap-2 px-3 py-2.5 transition-colors',
                  active ? 'bg-surface-elevated border-l-2 border-l-accent' : 'hover:bg-surface-elevated/50',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectSymbol(inst.symbol)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-primary">{inst.symbol}</span>
                    <span className="font-mono tabular-nums text-xs text-ink-primary">
                      {formatPrice(inst.lastPrice, inst.priceScale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-[11px] text-ink-muted truncate">{inst.sector}</span>
                    <span className={clsx('font-mono tabular-nums text-[11px]', up ? 'text-gain' : 'text-loss')}>
                      {formatSignedPct(inst.changePct)}
                    </span>
                  </div>
                </button>

                {primaryWatchlist && onToggleWatchlist && (
                  <button
                    type="button"
                    aria-label={inWatchlist ? `Remove ${inst.symbol} from watchlist` : `Add ${inst.symbol} to watchlist`}
                    onClick={() => onToggleWatchlist(primaryWatchlist.id, inst.symbol, inWatchlist)}
                    className={clsx(
                      'p-1 rounded-sm shrink-0 transition-colors',
                      inWatchlist ? 'text-accent hover:text-ink-muted' : 'text-ink-muted hover:text-accent',
                    )}
                  >
                    <Star className={clsx('h-3.5 w-3.5', inWatchlist && 'fill-current')} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}
