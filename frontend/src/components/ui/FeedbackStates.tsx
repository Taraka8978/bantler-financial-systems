import type { CSSProperties, ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { clsx } from 'clsx';

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={clsx('animate-pulse rounded-sm bg-surface-elevated', className)}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-border rounded-md bg-canvas/40">
      <Inbox className="h-6 w-6 text-ink-muted mb-2" />
      <p className="text-sm font-medium text-ink-primary">{title}</p>
      <p className="text-xs text-ink-secondary mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  code,
  onRetry,
}: {
  message: string;
  code?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-md border border-loss/35 bg-loss-soft px-3.5 py-2.5 text-xs text-loss"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          {code && <span className="font-mono font-semibold mr-1.5">[{code}]</span>}
          <span>{message}</span>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 underline font-medium hover:opacity-80"
        >
          Retry
        </button>
      )}
    </div>
  );
}
