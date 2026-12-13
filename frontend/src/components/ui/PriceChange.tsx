import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { clsx } from 'clsx';
import { formatPrice, formatSignedPct } from '@/lib/format';

export function PriceChange({
  change,
  changePct,
  priceScale = 2,
  compact = false,
}: {
  change: number;
  changePct: number;
  priceScale?: number;
  compact?: boolean;
}) {
  const positive = change > 0;
  const negative = change < 0;
  const toneClass = positive ? 'text-gain' : negative ? 'text-loss' : 'text-ink-secondary';
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;

  return (
    <span className={clsx('inline-flex items-center gap-1 font-mono tabular-nums text-xs', toneClass)}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {!compact && (
        <span>
          {positive ? '+' : ''}
          {formatPrice(change, priceScale)}
        </span>
      )}
      <span>({formatSignedPct(changePct)})</span>
    </span>
  );
}
