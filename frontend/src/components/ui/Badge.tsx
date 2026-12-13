import type { ReactNode } from 'react';
import { clsx } from 'clsx';

export type BadgeTone = 'neutral' | 'accent' | 'gain' | 'loss' | 'warn';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-elevated text-ink-secondary border-border',
  accent: 'bg-accent-soft text-accent border-accent/30',
  gain: 'bg-gain-soft text-gain border-gain/30',
  loss: 'bg-loss-soft text-loss border-loss/30',
  warn: 'bg-warn-soft text-warn border-warn/30',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase tabular-nums',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function orderStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'FILLED':
      return 'gain';
    case 'PARTIALLY_FILLED':
      return 'accent';
    case 'NEW':
      return 'neutral';
    case 'CANCELLED':
      return 'warn';
    case 'REJECTED':
      return 'loss';
    default:
      return 'neutral';
  }
}

export function simulatorStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'RUNNING':
      return 'gain';
    case 'PAUSED':
      return 'warn';
    case 'STOPPED':
      return 'loss';
    default:
      return 'neutral';
  }
}
