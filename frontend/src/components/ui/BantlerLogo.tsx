import { clsx } from 'clsx';

export function BantlerMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={clsx('shrink-0', className)}
    >
      <defs>
        <linearGradient id="bantlerMarkGrad" x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#0B0F14" stroke="#334155" strokeWidth="2" />
      <path
        d="M17 28V11H39.5L47 18.5V25.5L41.5 31H24"
        stroke="url(#bantlerMarkGrad)"
        strokeWidth="3.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M23.5 25V17H36.5L40.5 21V23.5L36.5 27.5H23.5"
        stroke="url(#bantlerMarkGrad)"
        strokeWidth="3.0"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M17 32.5H41.5L47 38V45.5L39.5 53H17V32.5Z"
        stroke="url(#bantlerMarkGrad)"
        strokeWidth="3.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M23.5 39.5V47H36.5L40.5 43V40.5L36.5 36.5"
        stroke="url(#bantlerMarkGrad)"
        strokeWidth="3.0"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <polygon points="21.5,34.5 40.5,34.5 38,37.5 24,37.5" fill="#14B8A6" />
    </svg>
  );
}

export function BantlerLogo({
  variant = 'lockup',
  title = 'Bantler Financial Systems',
  subtitle,
  size = 'md',
}: {
  variant?: 'mark' | 'lockup';
  title?: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const markSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';

  if (variant === 'mark') {
    return <BantlerMark className={markSize} />;
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <BantlerMark className={markSize} />
      <div className="min-w-0">
        <div
          className={clsx(
            'font-semibold tracking-tight leading-none text-ink-primary truncate',
            size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-base' : 'text-xs sm:text-sm',
          )}
        >
          {title}
        </div>
        {subtitle && (
          <div className="hidden sm:block text-[11px] text-ink-muted mt-0.5 truncate">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
