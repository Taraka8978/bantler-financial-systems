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
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import type { UserAccount } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/FeedbackStates';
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
  if (!hash) return { view: 'landing', authMode: 'login' };
  if (hash === 'login') return { view: 'auth', authMode: 'login' };
  if (hash === 'register') return { view: 'auth', authMode: 'register' };
  if (hash === 'terminal') return { view: 'terminal', authMode: 'login' };
  if (hash === 'markets') return { view: 'markets', authMode: 'login' };
  if (hash.startsWith('markets/')) {
    return { view: 'instrument', authMode: 'login', detailSymbol: decodeURIComponent(hash.slice('markets/'.length)) };
  }
  if (hash === 'orders') return { view: 'orders', authMode: 'login' };
  if (hash === 'portfolio') return { view: 'portfolio', authMode: 'login' };
  if (hash === 'insights') return { view: 'insights', authMode: 'login' };
  if (hash === 'settings') return { view: 'settings', authMode: 'login' };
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
      {/* Top Workspace Header */}
      <header className="border-b border-border bg-surface sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="flex items-center gap-2.5 shrink-0 text-left"
            >
              <div className="h-7 w-7 rounded-sm border border-border-strong bg-surface-elevated flex items-center justify-center font-bold text-xs">
                B<span className="text-accent">.</span>
              </div>
              <span className="text-sm font-semibold tracking-tight hidden sm:inline">Bantler Markets</span>
            </button>

            <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id || (item.id === 'markets' && view === 'instrument');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={clsx(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-colors',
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

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-sm border border-border bg-canvas px-2.5 py-1 text-[11px] text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Simulated Paper Trading
            </span>

            <div className="hidden sm:block text-right">
              <div className="text-xs font-medium leading-none">{user.fullName}</div>
              <div className="text-[11px] font-mono text-ink-muted mt-0.5">{user.accountCode}</div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              aria-label="Sign out"
              onClick={() => logoutMutation.mutate()}
              loading={logoutMutation.isPending}
              className="hidden md:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="md:hidden p-1.5 rounded-sm border border-border text-ink-secondary hover:text-ink-primary"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-border bg-surface px-4 py-3 space-y-1">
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
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 py-5">
        {view === 'terminal' && (
          <DashboardPage
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            onOpenInstrumentDetail={(sym) => {
              syncRoute('instrument', authMode, sym);
            }}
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
    </div>
  );
}
