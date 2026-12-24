import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'bantler.theme';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function applyDocumentTheme(resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredPreference());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    applyDocumentTheme(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  };

  return (
    <ThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      preference: 'system',
      resolvedTheme: getSystemTheme(),
      setPreference: () => {},
    };
  }
  return ctx;
}

export function getChartPalette(theme: ResolvedTheme) {
  if (theme === 'light') {
    return {
      background: '#ffffff',
      textColor: '#475569',
      grid: 'rgba(15, 23, 42, 0.06)',
      border: '#cbd5e1',
      crosshair: '#94a3b8',
      labelBg: '#0f172a',
      up: '#009c64',
      down: '#e11d48',
      accent: '#0d9488',
      areaTop: 'rgba(13, 148, 136, 0.22)',
      areaBottom: 'rgba(13, 148, 136, 0.02)',
      volumeUp: 'rgba(0, 156, 100, 0.24)',
      volumeDown: 'rgba(225, 29, 72, 0.24)',
      ema: '#0284c7',
      sma: '#d97706',
      bb: 'rgba(79, 70, 229, 0.72)',
    };
  }
  return {
    background: '#111622',
    textColor: '#8b95a7',
    grid: 'rgba(42, 46, 57, 0.55)',
    border: '#222938',
    crosshair: '#5d606b',
    labelBg: '#1a202e',
    up: '#089981',
    down: '#f23645',
    accent: '#14b8a6',
    areaTop: 'rgba(20, 184, 166, 0.28)',
    areaBottom: 'rgba(20, 184, 166, 0.02)',
    volumeUp: 'rgba(8, 153, 129, 0.28)',
    volumeDown: 'rgba(242, 54, 69, 0.28)',
    ema: '#38bdf8',
    sma: '#f59e0b',
    bb: 'rgba(129, 140, 248, 0.75)',
  };
}
