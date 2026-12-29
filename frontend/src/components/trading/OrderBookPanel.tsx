import type { OrderBookSnapshot } from '@/types/api';
import { formatPrice, formatQuantity } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';

export function OrderBookPanel({
  snapshot,
  priceScale,
  quantityScale,
  loading,
  error,
  onSelectPrice,
  onRetry,
}: {
  snapshot?: OrderBookSnapshot;
  priceScale: number;
  quantityScale: number;
  loading?: boolean;
  error?: string | null;
  onSelectPrice?: (price: number) => void;
  onRetry?: () => void;
}) {
  const asks = snapshot ? [...snapshot.asks].slice(0, 8).reverse() : [];
  const bids = snapshot ? snapshot.bids.slice(0, 8) : [];

  const maxDepth = Math.max(
    1,
    ...asks.map((a) => a.totalQuantity),
    ...bids.map((b) => b.totalQuantity),
  );

  const totalBidNotional = bids.reduce((acc, l) => acc + l.price * l.totalQuantity, 0);
  const totalAskNotional = asks.reduce((acc, l) => acc + l.price * l.totalQuantity, 0);
  const combinedNotional = totalBidNotional + totalAskNotional;
  const bidRatioPct = combinedNotional > 0 ? Math.round((totalBidNotional / combinedNotional) * 100) : 50;
  const askRatioPct = 100 - bidRatioPct;

  return (
    <Card
      title="Order Book"
      subtitle="Bantler Core FIFO Depth"
      bodyClassName="p-0"
    >
      {error ? (
        <div className="p-3">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : loading && !snapshot ? (
        <div className="p-3 space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      ) : !snapshot || (asks.length === 0 && bids.length === 0) ? (
        <div className="p-3">
          <EmptyState
            title="Order book is empty"
            description="No resting limit orders currently on this book. Submit a limit order or ensure simulation is running."
          />
        </div>
      ) : (
        <div className="text-xs font-mono tabular-nums">
          {/* Live Bid / Ask Depth Imbalance Meter */}
          <div className="px-3 py-2 border-b border-border bg-canvas/40 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-sans uppercase tracking-wider">
              <span className="text-gain font-semibold">Bid Depth {bidRatioPct}%</span>
              <span className="text-ink-muted">Book Pressure</span>
              <span className="text-loss font-semibold">Ask Depth {askRatioPct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-elevated">
              <div className="bg-gain transition-all duration-300" style={{ width: `${bidRatioPct}%` }} />
              <div className="bg-loss transition-all duration-300" style={{ width: `${askRatioPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-3 px-3 py-1.5 text-[10px] font-sans font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
            <span>Price</span>
            <span className="text-right">Size</span>
            <span className="text-right">Orders</span>
          </div>

          {/* Asks (lowest ask closest to spread at bottom) */}
          <div className="divide-y divide-border/40">
            {asks.length === 0 ? (
              <div className="px-3 py-2 text-[11px] font-sans text-ink-muted text-center">No resting asks</div>
            ) : (
              asks.map((level) => {
                const widthPct = Math.min(100, Math.round((level.totalQuantity / maxDepth) * 100));
                return (
                  <button
                    key={`ask-${level.price}`}
                    type="button"
                    onClick={() => onSelectPrice?.(level.price)}
                    className="relative w-full grid grid-cols-3 items-center px-3 py-1 text-left hover:bg-surface-elevated transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 right-0 bg-loss-soft pointer-events-none"
                      style={{ width: `${widthPct}%` }}
                    />
                    <span className="relative text-loss font-medium">
                      {formatPrice(level.price, priceScale)}
                    </span>
                    <span className="relative text-right text-ink-primary">
                      {formatQuantity(level.totalQuantity, quantityScale)}
                    </span>
                    <span className="relative text-right text-ink-muted">{level.orderCount}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Spread Bar */}
          <div className="flex items-center justify-between px-3 py-1.5 bg-canvas border-y border-border text-[11px]">
            <span className="font-sans text-ink-muted">Spread</span>
            <span className="text-ink-secondary">
              {snapshot.spread !== null ? formatPrice(snapshot.spread, priceScale) : '—'}
              {snapshot.midpoint !== null && (
                <span className="text-ink-muted ml-2">
                  Mid {formatPrice(snapshot.midpoint, priceScale)}
                </span>
              )}
            </span>
          </div>

          {/* Bids */}
          <div className="divide-y divide-border/40">
            {bids.length === 0 ? (
              <div className="px-3 py-2 text-[11px] font-sans text-ink-muted text-center">No resting bids</div>
            ) : (
              bids.map((level) => {
                const widthPct = Math.min(100, Math.round((level.totalQuantity / maxDepth) * 100));
                return (
                  <button
                    key={`bid-${level.price}`}
                    type="button"
                    onClick={() => onSelectPrice?.(level.price)}
                    className="relative w-full grid grid-cols-3 items-center px-3 py-1 text-left hover:bg-surface-elevated transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 right-0 bg-gain-soft pointer-events-none"
                      style={{ width: `${widthPct}%` }}
                    />
                    <span className="relative text-gain font-medium">
                      {formatPrice(level.price, priceScale)}
                    </span>
                    <span className="relative text-right text-ink-primary">
                      {formatQuantity(level.totalQuantity, quantityScale)}
                    </span>
                    <span className="relative text-right text-ink-muted">{level.orderCount}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
