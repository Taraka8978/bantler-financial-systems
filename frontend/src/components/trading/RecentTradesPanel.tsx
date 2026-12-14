import type { PublicTrade } from '@/types/api';
import { formatPrice, formatQuantity } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { EmptyState, Skeleton } from '@/components/ui/FeedbackStates';

export function RecentTradesPanel({
  trades,
  priceScale,
  quantityScale,
  loading,
}: {
  trades: PublicTrade[];
  priceScale: number;
  quantityScale: number;
  loading?: boolean;
}) {
  return (
    <Card title="Market Tape" subtitle="Executed Simulated Matches" bodyClassName="p-0 flex-1 flex flex-col" className="h-full flex flex-col">
      {loading && trades.length === 0 ? (
        <div className="p-3 space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      ) : trades.length === 0 ? (
        <div className="p-4 flex-1 flex items-center justify-center min-h-[190px]">
          <EmptyState
            title="No executions yet"
            description="Completed matches for this instrument will appear here in real time."
          />
        </div>
      ) : (
        <div className="max-h-64 overflow-y-auto text-xs font-mono tabular-nums">
          <div className="grid grid-cols-3 px-3 py-1.5 text-[10px] font-sans font-semibold uppercase tracking-wider text-ink-muted border-b border-border sticky top-0 bg-surface">
            <span>Price</span>
            <span className="text-right">Size</span>
            <span className="text-right">Time</span>
          </div>
          <div className="divide-y divide-border/40">
            {trades.slice(0, 20).map((t) => (
              <div key={t.tradeId} className="grid grid-cols-3 px-3 py-1">
                <span className={t.takerSide === 'BUY' ? 'text-gain' : 'text-loss'}>
                  {formatPrice(t.price, priceScale)}
                </span>
                <span className="text-right text-ink-primary">
                  {formatQuantity(t.quantity, quantityScale)}
                </span>
                <span className="text-right text-ink-muted">
                  {new Date(t.executedAt).toLocaleTimeString('en-US', {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
