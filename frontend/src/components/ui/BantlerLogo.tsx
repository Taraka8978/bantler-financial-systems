import { useId } from 'react';
import { clsx } from 'clsx';

export function BantlerMark({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const blueId = `bantlerBlueWave-${uid}`;
  const greenId = `bantlerGreenArrow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={clsx('shrink-0', className)}
    >
      <defs>
        <linearGradient id={blueId} x1="14" y1="50" x2="46" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0066FF" />
          <stop offset="100%" stopColor="#1D9BF0" />
        </linearGradient>
        <linearGradient id={greenId} x1="14" y1="43" x2="51" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00B96B" />
          <stop offset="100%" stopColor="#14E88D" />
        </linearGradient>
      </defs>
      {/* Dark obsidian badge */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#081120" stroke="#1E3250" strokeWidth="2" />

      {/* Crisp geometric B frame (upper stem & upper bowl, cleanly separated from chart arrows) */}
      <path
        d="M17 31.5V13.5H31.5C37.8 13.5 41.8 16.4 42.3 20.4"
        stroke="#2B6FF7"
        strokeWidth="4.0"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* Lower B bowl (cleanly separated from center waist and bottom-left diagonal) */}
      <path
        d="M42.3 32.8C45.7 35 47.4 38.2 47.4 42.0C47.4 47.5 43.0 51.2 35.4 51.2H24.2"
        stroke="#2B6FF7"
        strokeWidth="4.0"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />

      {/* Lower parallel market trajectory (electric cobalt) */}
      <path
        d="M15.2 50.5L25.0 40.3L29.6 44.3L43.2 26.8"
        stroke={`url(#${blueId})`}
        strokeWidth="3.8"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* Upper primary market trajectory (emerald green) */}
      <path
        d="M15.2 42.2L24.5 32.4L29.3 36.6L46.8 14.3"
        stroke={`url(#${greenId})`}
        strokeWidth="4.0"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* Sharp breakout arrowhead */}
      <polygon points="50.8,9.2 41.3,13.5 48.9,19.3" fill="#14E88D" />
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
