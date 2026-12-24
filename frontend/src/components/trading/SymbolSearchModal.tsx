import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { Instrument } from '@/types/api';
import { formatPrice, formatSignedPct } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';

export function SymbolSearchModal({
  open,
  instruments,
  selectedSymbol,
  onSelect,
  onClose,
}: {
  open: boolean;
  instruments: Instrument[];
  selectedSymbol: string;
  onSelect: (symbol: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('All');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const sectors = useMemo(
    () => ['All', ...Array.from(new Set(instruments.map((i) => i.sector))).sort()],
    [instruments],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return instruments.filter((i) => {
      const matchSector = sector === 'All' || i.sector === sector;
      const matchQuery =
        !q ||
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q);
      return matchSector && matchQuery;
    });
  }, [instruments, query, sector]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 backdrop-blur-[2px] pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Symbol Search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-md border border-border-strong bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="text-sm font-semibold text-ink-primary">Symbol Search</span>
          <button
            type="button"
            aria-label="Close symbol search"
            onClick={onClose}
            className="rounded-sm p-1 text-ink-muted hover:text-ink-primary hover:bg-surface-elevated"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-border px-4 py-2.5 flex items-center gap-2.5 bg-canvas">
          <Search className="h-4 w-4 text-ink-muted shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search synthetic ticker, company name, or sector (e.g. NVRX, Semiconductors)..."
            aria-label="Search symbols"
            className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="hidden sm:inline-block rounded-sm border border-border px-1.5 py-0.5 text-[10px] font-mono text-ink-muted">
            ESC
          </kbd>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b border-border bg-surface">
          {sectors.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSector(sec)}
              className={clsx(
                'shrink-0 px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors',
                sector === sec
                  ? 'bg-accent-soft text-accent border border-accent/30'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-elevated border border-transparent',
              )}
            >
              {sec}
            </button>
          ))}
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-border/50">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-ink-muted">
              No synthetic instruments match "{query}".
            </div>
          ) : (
            filtered.map((inst) => {
              const active = inst.symbol === selectedSymbol;
              const up = inst.changePct >= 0;
              return (
                <button
                  key={inst.symbol}
                  type="button"
                  onClick={() => {
                    onSelect(inst.symbol);
                    onClose();
                  }}
                  className={clsx(
                    'w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors',
                    active ? 'bg-surface-elevated' : 'hover:bg-surface-elevated/50',
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-bold text-ink-primary w-14 shrink-0">
                      {inst.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-ink-primary truncate">{inst.name}</div>
                      <div className="text-[11px] text-ink-muted">{inst.sector}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Badge tone="neutral">{inst.assetClass.replace('SYNTHETIC_', '')}</Badge>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs font-semibold text-ink-primary">
                        {formatPrice(inst.lastPrice, inst.priceScale)}
                      </div>
                      <div className={clsx('text-[11px]', up ? 'text-gain' : 'text-loss')}>
                        {formatSignedPct(inst.changePct)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
