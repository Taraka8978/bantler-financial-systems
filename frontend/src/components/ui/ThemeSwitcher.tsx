import { Monitor, Moon, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { useTheme, type ThemePreference } from '@/lib/theme';

const OPTIONS: Array<{ id: ThemePreference; label: string; icon: typeof Monitor }> = [
  { id: 'system', label: 'Auto', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { preference, resolvedTheme, setPreference } = useTheme();

  return (
    <div
      className="inline-flex items-center rounded-md border border-border bg-canvas p-0.5"
      role="group"
      aria-label={`Color theme (${preference}, active: ${resolvedTheme})`}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={`${opt.label} theme`}
            aria-label={`${opt.label} theme`}
            aria-pressed={active}
            onClick={() => setPreference(opt.id)}
            className={clsx(
              'inline-flex items-center gap-1 rounded-sm transition-colors text-[11px] font-medium',
              compact ? 'px-1.5 py-1' : 'px-2 py-1',
              active
                ? 'bg-surface-elevated text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-primary',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {!compact && <span className="hidden sm:inline">{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
