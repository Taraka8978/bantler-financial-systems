import type { ReactNode } from 'react';
import { clsx } from 'clsx';

export function Card({
  title,
  subtitle,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={clsx(
        'rounded-md border border-border bg-surface shadow-card flex flex-col min-w-0',
        className,
      )}
    >
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary truncate">{title}</h2>}
            {subtitle && <p className="text-[11px] text-ink-muted truncate mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={clsx('p-4 min-w-0', bodyClassName)}>{children}</div>
    </section>
  );
}
