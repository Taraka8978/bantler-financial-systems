import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Briefcase,
  Compass,
  ListOrdered,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import { useMarketStream } from '@/lib/useMarketStream';
import type { Instrument, UserAccount } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/FeedbackStates';
import { BantlerMark } from '@/components/ui/BantlerLogo';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { SymbolSearchModal } from '@/components/trading/SymbolSearchModal';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { MarketsExplorerPage } from '@/pages/MarketsExplorerPage';
import { InstrumentDetailPage } from '@/pages/InstrumentDetailPage';
import { OrdersTradesPage } from '@/pages/OrdersTradesPage';
import { PortfolioPage } from '@/pages/PortfolioPage';
import { InsightsPage } from '@/pages/InsightsPage';
import { SettingsPage } from '@/pages/SettingsPage';

type AppView =
  | 'landing'
  | 'auth'
  | 'terminal'
  | 'markets'
  | 'instrument'
  | 'orders'
  | 'portfolio'
  | 'insights'
  | 'settings';

const NAV_ITEMS: Array<{ id: Exclude<AppView, 'landing' | 'auth' | 'instrument'>; label: string; icon: typeof Activity }> = [
  { id: 'terminal', label: 'Terminal', icon: Activity },
  { id: 'markets', label: 'Markets', icon: Compass },
  { id: 'orders', label: 'Orders & Trades', icon: ListOrdered },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function parseHashRoute(): { view: AppView; authMode: 'login' | 'register'; detailSymbol?: string } {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();
  const route = hash || path;
  if (!route) return { view: 'landing', authMode: 'login' };
  if (route === 'login') return { view: 'auth', authMode: 'login' };
  if (route === 'register') return { view: 'auth', authMode: 'register' };
  if (route === 'terminal') return { view: 'terminal', authMode: 'login' };
  if (route === 'markets') return { view: 'markets', authMode: 'login' };
  if (route.startsWith('markets/')) {
    return { view: 'instrument', authMode: 'login', detailSymbol: decodeURIComponent(route.slice('markets/'.length)) };
  }
  if (route === 'orders') return { view: 'orders', authMode: 'login' };
  if (route === 'portfolio') return { view: 'portfolio', authMode: 'login' };
  if (route === 'insights') return { view: 'insights', authMode: 'login' };
  if (route === 'settings') return { view: 'settings', authMode: 'login' };
  return { view: 'landing', authMode: 'login' };
}

function buildHash(view: AppView, authMode: 'login' | 'register', detailSymbol: string): string {
  switch (view) {
    case 'landing':
      return '#/';
    case 'auth':
      return `#/${authMode}`;
    case 'instrument':
      return `#/markets/${encodeURIComponent(detailSymbol)}`;
    default:
      return `#/${view}`;
  }
}

export default function App() {
  const queryClient = useQueryClient();
  const initial = parseHashRoute();
  const [view, setView] = useState<AppView>(initial.view);
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initial.authMode);
  const [selectedSymbol, setSelectedSymbol] = useState('BTLX');
  const [detailSymbol, setDetailSymbol] = useState(initial.detailSymbol ?? 'BTLX');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);

  const syncRoute = (nextView: AppView, nextAuthMode = authMode, nextDetailSymbol = detailSymbol) => {
    setView(nextView);
    setAuthMode(nextAuthMode);
    setDetailSymbol(nextDetailSymbol);
    const targetHash = buildHash(nextView, nextAuthMode, nextDetailSymbol);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setView(parsed.view);
      setAuthMode(parsed.authMode);
      if (parsed.detailSymbol) setDetailSymbol(parsed.detailSymbol);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const meQuery = useQuery<UserAccount | null>({
    queryKey: ['me'],
    queryFn: async () => {
      const res = await api.session();
      return res.authenticated && res.user ? res.user : null;
    },
    retry: false,
  });

  const user = meQuery.data ?? null;
  const streamStatus = useMarketStream(Boolean(user));

  const headerInstrumentsQuery = useQuery<Instrument[]>({
    queryKey: ['instruments'],
    queryFn: () => api.listInstruments(),
    enabled: Boolean(user),
    staleTime: 4000,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (user && view !== 'landing' && view !== 'auth') {
          e.preventDefault();
          setSymbolSearchOpen((open) => !open);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, view]);

  useEffect(() => {
    if (!meQuery.isLoading && user && view === 'auth') {
      syncRoute('terminal');
    }
    if (
      !meQuery.isLoading &&
      !user &&
      view !== 'landing' &&
      view !== 'auth'
    ) {
      syncRoute('auth', 'login');
    }
  }, [meQuery.isLoading, user, view]);

  const logoutMutation = useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      queryClient.setQueryData(['me'], null);
      queryClient.clear();
      syncRoute('landing');
    },
  });

  if (meQuery.isLoading && view !== 'landing') {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (view === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(user)}
        onNavigateAuth={(mode) => syncRoute('auth', mode)}
        onNavigateApp={() => syncRoute('terminal')}
      />
    );
  }

  if (view === 'auth' || !user) {
    return (
      <AuthPage
        initialMode={authMode}
        onBack={() => syncRoute('landing')}
        onSuccess={(loggedInUser) => {
          queryClient.setQueryData(['me'], loggedInUser);
          syncRoute('terminal');
        }}
      />
    );
  }

  const navigate = (next: AppView) => {
    syncRoute(next);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      {/* Top TradingView-Style Workspace Header */}
      <header className="border-b border-border bg-surface sticky top-0 z-40">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-4 h-12 flex items-center justify-between gap-2 xl:gap-3">
          <div className="flex items-center gap-2 xl:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="flex items-center gap-2 shrink-0 text-left group"
            >
              <BantlerMark className="h-6 w-6 transition-transform group-hover:scale-105" />
              <span className="text-sm font-semibold tracking-tight hidden sm:inline">Bantler</span>
            </button>

            <button
              type="button"
              onClick={() => setSymbolSearchOpen(true)}
              aria-label="Open symbol search"
              className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-sm border border-border bg-canvas hover:border-border-strong text-xs text-ink-secondary hover:text-ink-primary transition-colors shrink-0"
            >
              <Search className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono font-semibold text-ink-primary">{selectedSymbol}</span>
              <span className="hidden 2xl:inline text-ink-muted">Search</span>
              <kbd className="hidden 2xl:inline px-1.5 py-0.5 text-[10px] font-mono rounded-sm bg-surface border border-border text-ink-muted">
                Ctrl+K
              </kbd>
            </button>

            <nav className="hidden lg:flex items-center gap-0.5 min-w-0" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id || (item.id === 'markets' && view === 'instrument');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={clsx(
                      'inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap',
                      active
                        ? 'bg-surface-elevated text-ink-primary border border-border-strong'
                        : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-elevated/50',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 text-accent" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher compact />
            <span className="hidden 2xl:inline-flex items-center gap-1.5 rounded-sm border border-border bg-canvas px-2 py-1 text-[11px] text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Paper Trading
            </span>

            <div className="hidden xl:block text-right">
              <div className="text-xs font-medium leading-none">{user.fullName}</div>
              <div className="text-[10px] font-mono text-ink-muted mt-0.5">{user.accountCode}</div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              aria-label="Sign out"
              onClick={() => logoutMutation.mutate()}
              loading={logoutMutation.isPending}
              className="hidden lg:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Sign Out</span>
            </Button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden p-1.5 rounded-sm border border-border text-ink-secondary hover:text-ink-primary"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Nav Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-border bg-surface px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={clsx(
                    'w-full flex items-center gap-2 px-3 py-2 rounded-sm text-xs font-medium',
                    active ? 'bg-surface-elevated text-ink-primary' : 'text-ink-secondary',
                  )}
                >
                  <Icon className="h-4 w-4 text-accent" />
                  {item.label}
                </button>
              );
            })}
            <div className="pt-2 border-t border-border flex items-center justify-between">
              <span className="text-xs text-ink-muted">{user.email}</span>
              <Button variant="danger" size="sm" onClick={() => logoutMutation.mutate()}>
                Sign Out
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 py-4">
        {view === 'terminal' && (
          <DashboardPage
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            onOpenInstrumentDetail={(sym) => {
              syncRoute('instrument', authMode, sym);
            }}
            onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
            streamStatus={streamStatus}
          />
        )}
        {view === 'markets' && (
          <MarketsExplorerPage
            onSelectForTrade={(sym) => {
              setSelectedSymbol(sym);
              syncRoute('terminal');
            }}
            onOpenDetail={(sym) => {
              syncRoute('instrument', authMode, sym);
            }}
            streamStatus={streamStatus}
          />
        )}
        {view === 'instrument' && (
          <InstrumentDetailPage
            symbol={detailSymbol}
            onBack={() => syncRoute('markets')}
            onTrade={(sym) => {
              setSelectedSymbol(sym);
              syncRoute('terminal');
            }}
          />
        )}
        {view === 'orders' && <OrdersTradesPage />}
        {view === 'portfolio' && (
          <PortfolioPage
            onSelectSymbol={(sym) => {
              setSelectedSymbol(sym);
              syncRoute('terminal');
            }}
          />
        )}
        {view === 'insights' && (
          <InsightsPage
            onSelectSymbol={(sym) => {
              setSelectedSymbol(sym);
              syncRoute('terminal');
            }}
          />
        )}
        {view === 'settings' && (
          <SettingsPage
            user={user}
            onUserUpdated={(updated) => queryClient.setQueryData(['me'], updated)}
          />
        )}
      </main>

      <SymbolSearchModal
        open={symbolSearchOpen}
        instruments={headerInstrumentsQuery.data ?? []}
        selectedSymbol={selectedSymbol}
        onSelect={(sym) => {
          setSelectedSymbol(sym);
          setSymbolSearchOpen(false);
          if (view !== 'terminal') {
            syncRoute('terminal');
          }
        }}
        onClose={() => setSymbolSearchOpen(false)}
      />
    </div>
  );
}
