import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  mono?: boolean;
}

export function Input({
  label,
  error,
  hint,
  mono = false,
  id,
  className,
  ...props
}: InputProps) {
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-ink-secondary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={clsx(
          'w-full h-9 rounded-md border bg-canvas px-3 text-sm text-ink-primary placeholder:text-ink-muted transition-colors',
          error ? 'border-loss' : 'border-border-strong focus:border-accent',
          mono && 'font-mono tabular-nums',
          className,
        )}
        {...props}
      />
      {error && <p className="text-xs text-loss">{error}</p>}
      {!error && hint && <p className="text-[11px] text-ink-muted">{hint}</p>}
    </div>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export function Select({ label, error, id, className, children, ...props }: SelectProps) {
  const selectId = id || (label ? `select-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-ink-secondary">
          {label}
        </label>
      )}
      <select
        id={selectId}
        style={{ colorScheme: 'dark' }}
        className={clsx(
          'w-full h-9 rounded-md border bg-canvas px-2.5 text-sm text-ink-primary transition-colors',
          error ? 'border-loss' : 'border-border-strong focus:border-accent',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-loss">{error}</p>}
    </div>
  );
}
