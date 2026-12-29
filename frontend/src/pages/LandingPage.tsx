import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  Cpu,
  Layers,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatPrice, formatSignedPct } from '@/lib/format';
import { ScrollReveal, useElementScrollProgress, useScrollMetrics } from '@/lib/useScrollEffects';
import type { FlowSignal, Instrument } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Badge, simulatorStatusTone, type BadgeTone } from '@/components/ui/Badge';
import { BantlerLogo, BantlerMark } from '@/components/ui/BantlerLogo';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { PriceChange } from '@/components/ui/PriceChange';
import { CandlestickChart } from '@/components/charts/CandlestickChart';
import { MiniMarketChart } from '@/components/charts/MiniMarketChart';
import { SymbolSearchModal } from '@/components/trading/SymbolSearchModal';

type ShowcaseTab = 'markets' | 'matching' | 'portfolio' | 'insights';

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; icon: typeof Compass }> = [
  { id: 'markets', label: 'Screener & Money Flow', icon: Compass },
  { id: 'matching', label: 'Bantler Core Engine', icon: Cpu },
  { id: 'portfolio', label: 'Portfolio & Ledger', icon: BookOpen },
  { id: 'insights', label: 'Bantler Insights', icon: BarChart3 },
];

const BADGE_PALETTE: Record<string, string> = {
  BTLX: 'bg-slate-900 text-white dark:bg-sky-500/20 dark:text-sky-300',
  NVRX: 'bg-emerald-600 text-white',
  STRD: 'bg-blue-600 text-white',
  QNTX: 'bg-indigo-600 text-white',
  VLTG: 'bg-amber-600 text-white',
  CRDT: 'bg-teal-600 text-white',
  AERO: 'bg-cyan-700 text-white',
  HLTH: 'bg-rose-600 text-white',
};

function TickerAvatar({ symbol }: { symbol: string }) {
  const palette = BADGE_PALETTE[symbol] ?? 'bg-accent text-accent-ink';
  return (
    <span
      className={clsx(
        'h-8 w-8 rounded-lg inline-flex items-center justify-center font-mono text-[10px] font-bold tracking-tight shrink-0 shadow-sm ring-1 ring-inset ring-white/10',
        palette,
      )}
    >
      {symbol.slice(0, 3)}
    </span>
  );
}

function flowBadge(signal: FlowSignal): { label: string; tone: BadgeTone } {
  switch (signal) {
    case 'ACCUMULATION':
      return { label: 'Accumulation', tone: 'gain' };
    case 'BID_PRESSURE':
      return { label: 'Bid Pressure', tone: 'gain' };
    case 'DISTRIBUTION':
      return { label: 'Distribution', tone: 'loss' };
    case 'ASK_PRESSURE':
      return { label: 'Ask Pressure', tone: 'loss' };
    default:
      return { label: 'Balanced', tone: 'neutral' };
  }
}

export function LandingPage({
  isAuthenticated,
  onNavigateAuth,
  onNavigateApp,
}: {
  isAuthenticated: boolean;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onNavigateApp: () => void;
}) {
  const [previewSymbol, setPreviewSymbol] = useState('BTLX');
  const [previewTimeframe, setPreviewTimeframe] = useState('1m');
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('markets');
  const [searchOpen, setSearchOpen] = useState(false);

  const { scrollY, progress, scrolled } = useScrollMetrics();
  const showcaseScroll = useElementScrollProgress<HTMLDivElement>();

  const instrumentsQuery = useQuery({
    queryKey: ['public-instruments'],
    queryFn: () => api.listInstruments(),
    refetchInterval: 4000,
  });

  const flowQuery = useQuery({
    queryKey: ['public-market-flow'],
    queryFn: () => api.getMarketFlow(),
    refetchInterval: 4000,
  });

  const simQuery = useQuery({
    queryKey: ['simulator-status'],
    queryFn: () => api.getSimulatorStatus(),
    refetchInterval: 4000,
  });

  const bookQuery = useQuery({
    queryKey: ['public-orderbook', previewSymbol],
    queryFn: () => api.getOrderBook(previewSymbol, 6),
    refetchInterval: 4000,
  });

  const candlesQuery = useQuery({
    queryKey: ['public-candles', previewSymbol, previewTimeframe],
    queryFn: () => api.getCandles(previewSymbol, previewTimeframe),
    refetchInterval: 4000,
  });

  const instruments = instrumentsQuery.data ?? [];
  const activeInstrument =
    instruments.find((i) => i.symbol === previewSymbol) ?? instruments[0];
  const flowRows = flowQuery.data?.instruments ?? [];
  const activeFlow = flowRows.find((f) => f.symbol === (activeInstrument?.symbol ?? previewSymbol));
  const sectorSummaries = flowQuery.data?.sectors ?? [];

  const bidImb = activeFlow?.bookImbalancePct ?? 0;
  const bidRatioPct = Math.min(92, Math.max(8, Math.round((bidImb + 100) / 2)));

  const leaderLists = useMemo(() => {
    const byFlow = [...flowRows].sort((a, b) => b.flowScore - a.flowScore).slice(0, 5);
    const byVol = [...instruments].sort((a, b) => b.volume24h - a.volume24h).slice(0, 5);
    const byMove = [...instruments]
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
      .slice(0, 5);
    return { byFlow, byVol, byMove };
  }, [instruments, flowRows]);

  const selectAndScrollToSummary = (sym: string) => {
    setPreviewSymbol(sym);
    const el = document.getElementById('market-summary');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Scroll-responsive geometry for horizon backdrop & Superchart preview window
  const horizonOffset = Math.min(64, scrollY * 0.14);
  const frameScale = 0.94 + showcaseScroll.ratio * 0.06;
  const frameTilt = (1 - showcaseScroll.ratio) * 3.5;

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col overflow-x-clip">
      {/* TradingView-Style Sticky Header with Live Scroll Progress Indicator */}
      <header
        className={clsx(
          'sticky top-0 z-30 border-b transition-shadow duration-200 bg-surface',
          scrolled ? 'border-border-strong shadow-card' : 'border-border',
        )}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <BantlerLogo
              title="Bantler Financial Systems"
              subtitle="Where Markets Meet Intelligence"
              size="md"
            />

            <nav className="hidden lg:flex items-center gap-5 text-xs font-medium text-ink-secondary" aria-label="Landing navigation">
              <a href="#superchart" className="hover:text-ink-primary transition-colors">Supercharts</a>
              <a href="#market-summary" className="hover:text-ink-primary transition-colors">Market Summary</a>
              <a href="#platform" className="hover:text-ink-primary transition-colors">Money Flow</a>
              <a href="#methodology" className="hover:text-ink-primary transition-colors">Core Engine</a>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search markets"
              className="hidden md:inline-flex items-center gap-2 rounded-full border border-border-strong bg-canvas px-3.5 py-1.5 text-xs text-ink-secondary hover:border-accent hover:text-ink-primary transition-colors w-44 xl:w-56 justify-between"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                Search markets...
              </span>
              <span className="font-mono text-[10px] text-ink-muted">Ctrl K</span>
            </button>

            <ThemeSwitcher compact />

            {isAuthenticated ? (
              <Button size="sm" onClick={onNavigateApp}>
                Open Terminal
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 sm:px-3"
                  onClick={() => onNavigateAuth('login')}
                >
                  Sign In
                </Button>
                <Button
                  size="sm"
                  className="px-3 sm:px-4 rounded-full"
                  onClick={() => onNavigateAuth('register')}
                >
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Start Paper Trading</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Continuous Scroll Progress Hairline */}
        <div className="h-[2px] w-full bg-transparent overflow-hidden">
          <div
            className="h-full bg-accent transition-[width] duration-75"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </header>

      <main className="flex-1">
        {/* Bantler Original Hero: Editorial Display Typography + Orbital Horizon + Scroll-Reactive Superchart */}
        <section className="relative pt-9 sm:pt-14 pb-8 px-4 sm:px-6 text-center">
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface shadow-card px-3.5 py-1 text-[11px] font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-gain animate-pulse" />
              <span>Bantler Core Engine</span>
              <span className="text-border-strong">•</span>
              <span className="font-mono text-ink-primary">8 Simulated Books</span>
              {simQuery.data && (
                <>
                  <span className="text-border-strong hidden sm:inline">•</span>
                  <span className="font-mono text-accent hidden sm:inline">Tick #{simQuery.data.tickCount}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-extrabold tracking-[-0.025em] leading-[1.04] text-ink-primary">
              Precision first.{' '}
              <span className="bg-gradient-to-r from-[#2B6FF7] via-[#0d9488] to-[#14E88D] bg-clip-text text-transparent">
                Markets unlocked.
              </span>
            </h1>

            <p className="text-sm sm:text-lg text-ink-secondary max-w-2xl mx-auto leading-relaxed">
              Analyze live candlestick structure, real-time order-book money flow, and deterministic FIFO matching inside a calm paper-trading workspace.
            </p>

            <div className="flex flex-col items-center gap-2.5 pt-2">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full sm:w-auto">
                {isAuthenticated ? (
                  <Button size="lg" className="w-full sm:w-auto rounded-full px-7 h-11" onClick={onNavigateApp}>
                    Open Superchart Terminal
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button size="lg" className="w-full sm:w-auto rounded-full px-7 h-11" onClick={() => onNavigateAuth('register')}>
                    Create Paper Account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="w-full sm:w-64 h-11 rounded-full border border-border-strong bg-surface shadow-card px-4 inline-flex items-center justify-between text-sm text-ink-secondary hover:border-accent hover:text-ink-primary transition-colors"
                >
                  <span className="inline-flex items-center gap-2 truncate min-w-0">
                    <Search className="h-4 w-4 text-accent shrink-0" />
                    <span className="truncate">Search synthetic tickers...</span>
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted shrink-0 whitespace-nowrap ml-2">Ctrl K</span>
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted pt-0.5">
                <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
                <span>
                  <strong>Simulated Paper-Trading Environment:</strong> $100,000.00 virtual cash, deterministic synthetic quotes, no real funds.
                </span>
              </div>
            </div>
          </div>

          {/* Orbital Horizon Artwork + Overlapping Scroll-Responsive Terminal Showcase */}
          <div id="superchart" className="max-w-7xl mx-auto mt-8 sm:mt-10 relative">
            {/* Curved Horizon Backdrop Banner with Scroll-Linked Parallax */}
            <div className="rounded-xl overflow-hidden border border-border-strong bg-[#050811] shadow-xl relative h-52 sm:h-72 lg:h-80">
              <img
                src="/bantler-horizon.jpg"
                alt="Global simulated financial network horizon"
                style={{ transform: `translate3d(0, ${horizonOffset}px, 0) scale(1.06)` }}
                className="w-full h-full object-cover object-center will-change-transform"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/80 pointer-events-none"
              />
            </div>

            {/* Overlapping Scroll-Linked Interactive Superchart Window */}
            <div
              ref={showcaseScroll.ref}
              style={{
                transform: `perspective(1200px) scale(${frameScale.toFixed(4)}) rotateX(${frameTilt.toFixed(2)}deg)`,
                transformOrigin: 'center top',
              }}
              className="relative z-10 -mt-20 sm:-mt-28 mx-auto max-w-6xl rounded-xl border border-border-strong bg-surface shadow-2xl overflow-hidden will-change-transform transition-shadow duration-300 text-left"
            >
              {/* Window Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5 bg-surface-elevated/80">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <TickerAvatar symbol={activeInstrument?.symbol ?? previewSymbol} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-primary">
                        {activeInstrument?.symbol ?? previewSymbol}
                      </span>
                      <span className="text-xs font-medium text-ink-secondary truncate">
                        {activeInstrument?.name ?? 'Loading instrument...'}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {activeInstrument?.sector ?? 'Simulated Market'} • Bantler Supercharts
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {activeInstrument && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-sm font-bold">
                        {formatPrice(activeInstrument.lastPrice, activeInstrument.priceScale)}
                      </span>
                      <PriceChange
                        change={activeInstrument.change}
                        changePct={activeInstrument.changePct}
                        priceScale={activeInstrument.priceScale}
                        compact
                      />
                    </div>
                  )}
                  {simQuery.data && (
                    <Badge tone={simulatorStatusTone(simQuery.data.status)}>
                      Sim {simQuery.data.status} • Tick #{simQuery.data.tickCount}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Superchart + Live Order Depth Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-9 border-b lg:border-b-0 lg:border-r border-border">
                  <CandlestickChart
                    symbol={previewSymbol}
                    candles={candlesQuery.data ?? []}
                    priceScale={activeInstrument?.priceScale ?? 2}
                    timeframe={previewTimeframe}
                    onTimeframeChange={setPreviewTimeframe}
                    simulatorStatus={simQuery.data?.status}
                    loading={candlesQuery.isLoading}
                    height={330}
                  />
                </div>

                <div className="lg:col-span-3 p-4 flex flex-col justify-between gap-4 bg-surface">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-ink-secondary">
                        Live Depth
                      </span>
                      <span className="font-mono text-[11px] text-ink-muted">
                        Spread {bookQuery.data?.spread != null ? formatPrice(bookQuery.data.spread, 2) : '—'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-gain font-semibold">Bids {bidRatioPct}%</span>
                        <span className="text-ink-muted">Imbalance</span>
                        <span className="text-loss font-semibold">Asks {100 - bidRatioPct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-elevated">
                        <div className="bg-gain transition-all duration-300" style={{ width: `${bidRatioPct}%` }} />
                        <div className="bg-loss transition-all duration-300" style={{ width: `${100 - bidRatioPct}%` }} />
                      </div>
                    </div>

                    <div className="space-y-1 font-mono tabular-nums text-xs">
                      <div className="grid grid-cols-2 text-[10px] font-sans uppercase text-ink-muted pb-1 border-b border-border">
                        <span>Ask Price</span>
                        <span className="text-right">Size</span>
                      </div>
                      {[...(bookQuery.data?.asks ?? [])].slice(0, 4).reverse().map((lvl) => (
                        <div key={`a-${lvl.price}`} className="flex justify-between text-loss">
                          <span>{formatPrice(lvl.price, 2)}</span>
                          <span className="text-ink-secondary">{lvl.totalQuantity}</span>
                        </div>
                      ))}

                      <div className="my-1.5 py-1 border-y border-border flex items-center justify-between text-[11px] text-ink-muted">
                        <span>Mid</span>
                        <span className="text-ink-primary font-semibold">
                          {bookQuery.data?.midpoint != null ? formatPrice(bookQuery.data.midpoint, 2) : '—'}
                        </span>
                      </div>

                      {(bookQuery.data?.bids ?? []).slice(0, 4).map((lvl) => (
                        <div key={`b-${lvl.price}`} className="flex justify-between text-gain">
                          <span>{formatPrice(lvl.price, 2)}</span>
                          <span className="text-ink-secondary">{lvl.totalQuantity}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>Starting Paper Cash</span>
                      <span className="font-mono text-ink-primary font-semibold">$100,000.00</span>
                    </div>
                    <Button
                      className="w-full"
                      size="sm"
                      onClick={() => (isAuthenticated ? onNavigateApp() : onNavigateAuth('register'))}
                    >
                      Trade {previewSymbol} in Terminal
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Caption underneath floating showcase matching TradingView Page 2 */}
            <div className="mt-5 text-center">
              <a
                href="#market-summary"
                className="inline-flex flex-col items-center text-xs group"
              >
                <span className="font-semibold text-ink-primary group-hover:text-accent transition-colors">
                  Explore live markets
                </span>
                <span className="text-ink-muted">For every level of simulated execution</span>
              </a>
            </div>
          </div>
        </section>

        {/* Page 2-3 Style: Market Summary & Synthetic Indices Card */}
        <section id="market-summary" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <ScrollReveal>
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => (isAuthenticated ? onNavigateApp() : onNavigateAuth('register'))}
                className="inline-flex items-center gap-1.5 font-display text-xl sm:text-2xl font-bold text-ink-primary hover:text-accent transition-colors"
              >
                Market summary
                <ChevronRight className="h-5 w-5" />
              </button>
              <span className="text-xs text-ink-muted hidden sm:inline">
                Click any synthetic asset below to inspect live curve &amp; depth
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Featured Selected Instrument Market Summary Card */}
              <div className="lg:col-span-7 rounded-xl border border-border bg-surface shadow-card p-5 flex flex-col justify-between gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <TickerAvatar symbol={activeInstrument?.symbol ?? previewSymbol} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-ink-primary">
                          {activeInstrument?.name ?? 'Loading...'}
                        </span>
                        <span className="font-mono text-xs text-ink-muted">{activeInstrument?.symbol ?? previewSymbol}</span>
                      </div>
                      <div className="flex items-baseline gap-2.5 mt-1">
                        <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-ink-primary">
                          {activeInstrument ? formatPrice(activeInstrument.lastPrice, activeInstrument.priceScale) : '—'}
                        </span>
                        {activeInstrument && (
                          <PriceChange
                            change={activeInstrument.change}
                            changePct={activeInstrument.changePct}
                            priceScale={activeInstrument.priceScale}
                            compact
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {activeFlow && (
                    <Badge tone={flowBadge(activeFlow.flowSignal).tone}>
                      MFI {activeFlow.moneyFlowIndex.toFixed(0)} • {flowBadge(activeFlow.flowSignal).label}
                    </Badge>
                  )}
                </div>

                {/* Live Interactive Sparkline Area Curve (TradingView Market Summary Style) */}
                <MiniMarketChart
                  candles={candlesQuery.data ?? []}
                  positive={(activeInstrument?.changePct ?? 0) >= 0}
                  priceScale={activeInstrument?.priceScale ?? 2}
                  loading={candlesQuery.isLoading}
                  height={148}
                />

                <div className="border-t border-border pt-3 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">Session High / Low</div>
                    <div className="font-mono tabular-nums font-medium mt-0.5">
                      {activeInstrument
                        ? `${formatPrice(activeInstrument.highPrice, activeInstrument.priceScale)} / ${formatPrice(activeInstrument.lowPrice, activeInstrument.priceScale)}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">Net Capital Flow</div>
                    <div
                      className={clsx(
                        'font-mono tabular-nums font-semibold mt-0.5',
                        (activeFlow?.netMoneyFlowNotional ?? 0) >= 0 ? 'text-gain' : 'text-loss',
                      )}
                    >
                      {activeFlow
                        ? `${activeFlow.netMoneyFlowNotional >= 0 ? '+' : ''}${formatCompactNumber(activeFlow.netMoneyFlowNotional)}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">24h Synthetic Vol</div>
                    <div className="font-mono tabular-nums font-medium mt-0.5">
                      {activeInstrument ? formatCompactNumber(activeInstrument.volume24h) : '—'}
                    </div>
                  </div>
                </div>

                {/* Instrument Quick Switcher Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                  {instruments.map((inst) => (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => setPreviewSymbol(inst.symbol)}
                      className={clsx(
                        'px-2.5 py-1 rounded-full text-xs font-mono font-medium transition-colors shrink-0 border',
                        inst.symbol === previewSymbol
                          ? 'bg-accent text-accent-ink border-transparent'
                          : 'bg-canvas text-ink-secondary border-border hover:text-ink-primary hover:border-border-strong',
                      )}
                    >
                      {inst.symbol}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean TradingView-Style List Card (All Synthetic Instruments) */}
              <div className="lg:col-span-5 rounded-xl border border-border bg-surface shadow-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-primary">Simulated Synthetic Instruments</span>
                  <span className="text-[11px] text-ink-muted font-mono">8 Active Books</span>
                </div>
                <div className="divide-y divide-border/50 max-h-[290px] overflow-y-auto">
                  {instruments.map((inst) => {
                    const selected = inst.symbol === previewSymbol;
                    const up = inst.changePct >= 0;
                    return (
                      <button
                        key={inst.symbol}
                        type="button"
                        onClick={() => setPreviewSymbol(inst.symbol)}
                        className={clsx(
                          'w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors',
                          selected ? 'bg-accent-soft/60' : 'hover:bg-surface-elevated/60',
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TickerAvatar symbol={inst.symbol} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink-primary truncate">{inst.name}</div>
                            <div className="text-[11px] font-mono text-ink-muted">
                              {inst.symbol} • {inst.sector}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-semibold text-ink-primary">
                            {formatPrice(inst.lastPrice, inst.priceScale)}
                          </div>
                          <div className={clsx('text-[11px] font-medium', up ? 'text-gain' : 'text-loss')}>
                            {formatSignedPct(inst.changePct)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* Bantler Market Pulse Matrix: Accumulation Flow / Liquidity & Volume / Top Session Movers */}
        {instruments.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
            <ScrollReveal>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Column 1: Live Accumulation & Order-Book Flow */}
                <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden flex flex-col">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-ink-primary inline-flex items-center gap-1.5">
                      Accumulation Flow
                      <ChevronRight className="h-4 w-4 text-ink-muted" />
                    </h3>
                    <span className="text-[10px] font-mono uppercase text-accent">Book Pressure</span>
                  </div>
                  <div className="divide-y divide-border/50 flex-1">
                    {(leaderLists.byFlow.length > 0 ? leaderLists.byFlow : leaderLists.byVol).map((row) => {
                      const flow = flowRows.find((f) => f.symbol === row.symbol);
                      const imb = flow?.bookImbalancePct ?? 0;
                      const mfi = flow?.moneyFlowIndex ?? 50;
                      const bidShare = Math.min(92, Math.max(8, Math.round((imb + 100) / 2)));
                      return (
                        <button
                          key={`flow-${row.symbol}`}
                          type="button"
                          onClick={() => selectAndScrollToSummary(row.symbol)}
                          className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-surface-elevated/60 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TickerAvatar symbol={row.symbol} />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-ink-primary truncate">{row.name}</div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] font-mono text-ink-muted">{row.symbol}</span>
                                <span className="h-1 w-14 rounded-full overflow-hidden flex bg-surface-elevated">
                                  <span className="bg-gain" style={{ width: `${bidShare}%` }} />
                                  <span className="bg-loss" style={{ width: `${100 - bidShare}%` }} />
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className={clsx('text-xs font-semibold', imb >= 0 ? 'text-gain' : 'text-loss')}>
                              {imb >= 0 ? '+' : ''}{imb.toFixed(1)}%
                            </div>
                            <div className="text-[10px] text-ink-muted">MFI {mfi.toFixed(0)}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Column 2 & 3: Liquidity & Volume + Session Volatility Movers */}
                {(
                  [
                    { title: 'Liquidity & Volume', items: leaderLists.byVol, key: 'vol', tag: '24h Depth' },
                    { title: 'Session Volatility', items: leaderLists.byMove, key: 'move', tag: 'Abs Move' },
                  ] as Array<{ title: string; items: Instrument[]; key: string; tag: string }>
                ).map((col) => (
                  <div
                    key={col.key}
                    className="rounded-xl border border-border bg-surface shadow-card overflow-hidden flex flex-col"
                  >
                    <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-ink-primary inline-flex items-center gap-1.5">
                        {col.title}
                        <ChevronRight className="h-4 w-4 text-ink-muted" />
                      </h3>
                      <span className="text-[10px] font-mono uppercase text-ink-muted">{col.tag}</span>
                    </div>
                    <div className="divide-y divide-border/50 flex-1">
                      {col.items.map((inst) => {
                        const up = inst.changePct >= 0;
                        return (
                          <button
                            key={`${col.key}-${inst.symbol}`}
                            type="button"
                            onClick={() => selectAndScrollToSummary(inst.symbol)}
                            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-surface-elevated/60 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TickerAvatar symbol={inst.symbol} />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-ink-primary truncate">{inst.name}</div>
                                <div className="text-[10px] font-mono text-ink-muted">
                                  {inst.symbol} • {inst.baseSpreadBps.toFixed(1)} bps
                                </div>
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-xs font-semibold text-ink-primary">
                                {formatPrice(inst.lastPrice, inst.priceScale)}
                              </div>
                              <div className={clsx('text-[11px]', up ? 'text-gain' : 'text-loss')}>
                                {col.key === 'vol'
                                  ? `${formatCompactNumber(inst.volume24h)} vol`
                                  : formatSignedPct(inst.changePct)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollReveal>
          </section>
        )}

        {/* Live Phoenix-Style Screener, Capital Flow & Platform Architecture */}
        <section id="platform" className="border-t border-border bg-surface/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <ScrollReveal>
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Engineered for live money flow &amp; precision execution
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-secondary mt-1 max-w-xl">
                    Scan live order-book imbalance, sector capital rotation, MFI-14 momentum, and deterministic Bantler Core order matching in real time.
                  </p>
                </div>
                <div className="flex flex-wrap lg:flex-nowrap shrink-0 gap-1.5" role="tablist" aria-label="Platform capabilities">
                  {SHOWCASE_TABS.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(t.id)}
                        className={clsx(
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-medium transition-colors',
                          active
                            ? 'border-accent bg-accent-soft text-ink-primary'
                            : 'border-border bg-surface text-ink-secondary hover:text-ink-primary hover:border-border-strong',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 text-accent" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            {activeTab === 'markets' && (
              <ScrollReveal className="space-y-4">
                {sectorSummaries.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                    {sectorSummaries.map((sec) => {
                      const pos = sec.netMoneyFlowNotional >= 0;
                      return (
                        <button
                          key={sec.sector}
                          type="button"
                          onClick={() => selectAndScrollToSummary(sec.leaderSymbol)}
                          className="rounded-md border border-border bg-surface shadow-card px-3 py-2 text-left hover:border-accent transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-primary">
                            <span className="truncate">{sec.sector}</span>
                            {pos ? (
                              <ArrowUpRight className="h-3 w-3 text-gain shrink-0" />
                            ) : (
                              <ArrowDownRight className="h-3 w-3 text-loss shrink-0" />
                            )}
                          </div>
                          <div className={clsx('font-mono tabular-nums text-xs font-semibold mt-0.5', pos ? 'text-gain' : 'text-loss')}>
                            {formatCompactNumber(sec.netMoneyFlowNotional)}
                          </div>
                          <div className="text-[10px] font-mono text-ink-muted mt-0.5">
                            Lead: {sec.leaderSymbol}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink-primary">
                      Phoenix-Style Live Money Flow Screener (8 Synthetic Instruments)
                    </span>
                    <span className="text-ink-muted">Click any instrument row to inspect above</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Instrument</th>
                          <th className="px-4 py-2.5 font-medium">Sector</th>
                          <th className="px-4 py-2.5 font-medium text-right">Last Price</th>
                          <th className="px-4 py-2.5 font-medium text-right">Session Move</th>
                          <th className="px-4 py-2.5 font-medium text-right">Book Imbalance</th>
                          <th className="px-4 py-2.5 font-medium text-right">MFI (14)</th>
                          <th className="px-4 py-2.5 font-medium text-right">Net Flow / Signal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {(flowRows.length > 0 ? flowRows : instruments.map((inst) => ({
                          ...inst,
                          bookImbalancePct: 0,
                          moneyFlowIndex: 50,
                          netMoneyFlowNotional: 0,
                          flowSignal: 'BALANCED' as FlowSignal,
                        }))).map((inst) => {
                          const sig = flowBadge(inst.flowSignal);
                          return (
                            <tr
                              key={inst.symbol}
                              onClick={() => selectAndScrollToSummary(inst.symbol)}
                              className={clsx(
                                'cursor-pointer transition-colors',
                                inst.symbol === previewSymbol ? 'bg-accent-soft/70' : 'hover:bg-surface-elevated/40',
                              )}
                            >
                              <td className="px-4 py-2.5">
                                <span className="font-mono font-semibold text-ink-primary">{inst.symbol}</span>
                                <span className="text-ink-muted ml-2 hidden sm:inline">{inst.name}</span>
                              </td>
                              <td className="px-4 py-2.5 text-ink-secondary">{inst.sector}</td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-right font-medium">
                                {formatPrice(inst.lastPrice, inst.priceScale)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <PriceChange
                                  change={inst.change}
                                  changePct={inst.changePct}
                                  priceScale={inst.priceScale}
                                  compact
                                />
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                                <span className={inst.bookImbalancePct >= 0 ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                                  {inst.bookImbalancePct >= 0 ? '+' : ''}
                                  {inst.bookImbalancePct.toFixed(1)}%
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                                {inst.moneyFlowIndex.toFixed(1)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <Badge tone={sig.tone}>{sig.label}</Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </ScrollReveal>
            )}

            {activeTab === 'matching' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Price-Time FIFO Priority',
                    body: 'Buy orders match lowest eligible asks; sell orders match highest eligible bids. Equal price levels strictly preserve FIFO sequence priority.',
                  },
                  {
                    title: 'Exact Resting-Price Settlement',
                    body: 'Every trade executes at the resting maker price in BigDecimal precision—never Java float or double—with tickSize and lotSize validation.',
                  },
                  {
                    title: 'Honest Market Order Policy',
                    body: 'Market orders sweep real resting depth without inventing synthetic liquidity. Unfilled market remainders cancel automatically while preserving fills.',
                  },
                ].map((card) => (
                  <div key={card.title} className="rounded-md border border-border bg-surface shadow-card p-5 space-y-2">
                    <div className="text-sm font-semibold text-ink-primary">{card.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'portfolio' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Strict Pre-Trade Reservations',
                    body: 'Active BUY limits reserve limitPrice × qty from availableCash; SELL orders reserve held asset shares so balances can never double-spend.',
                  },
                  {
                    title: 'Weighted-Average Cost Basis',
                    body: 'Buy fills recompute exact cost basis to 8 decimals; sell fills compute realized P&L delta and release reservations atomically.',
                  },
                  {
                    title: 'Append-Only Cash Ledger',
                    body: 'Every funding, reserve, release, debit, and credit writes an immutable row in account_ledger_entries for full balance reconciliation.',
                  },
                ].map((card) => (
                  <div key={card.title} className="rounded-md border border-border bg-surface shadow-card p-5 space-y-2">
                    <div className="text-sm font-semibold text-ink-primary">{card.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'insights' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Execution Fill Rate & Slippage',
                    body: 'Measures filled-to-submitted quantity ratios and basis-point drift versus submit-time simulated reference price with transparent formulas.',
                  },
                  {
                    title: 'Exposure & Concentration Tiers',
                    body: 'Breaks down cash vs. invested allocation, sector exposure, and single-instrument concentration risk tiers (Balanced, Moderate, High).',
                  },
                  {
                    title: 'Immutable Order Event Audit',
                    body: 'Inspect every state transition—ACCEPTED, PARTIAL_FILL, FILLED, CANCELLED, or REJECTED—with timestamps and rejection reasons.',
                  },
                ].map((card) => (
                  <div key={card.title} className="rounded-md border border-border bg-surface shadow-card p-5 space-y-2">
                    <div className="text-sm font-semibold text-ink-primary">{card.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Brand Showcase & Security Architecture */}
        <section id="methodology" className="border-t border-border">
          <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex items-center gap-5 rounded-xl border border-border bg-surface shadow-card p-5">
              <BantlerMark className="h-20 w-20 sm:h-24 sm:w-24 shrink-0" />
              <div className="min-w-0 space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-accent">
                  Bantler Financial Systems
                </div>
                <div className="text-base font-semibold text-ink-primary">
                  Where Markets Meet Intelligence.
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Built as a paper-trading simulation platform with deterministic seeded scenarios and zero real capital custody.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                {
                  icon: Lock,
                  title: 'HTTP-Only Signed Sessions & CSRF',
                  desc: 'HMAC-SHA256 cookies with SameSite protection, BCrypt cost-12 password hashing, and zero sensitive tokens in browser localStorage.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Transactional Book & DB Integrity',
                  desc: 'Pessimistic row locking prevents race conditions, while rollback hooks resync the in-memory book if persistence fails.',
                },
                {
                  icon: Activity,
                  title: 'Deterministic Seeded Simulation',
                  desc: 'Market price ticks use SplittableRandom seeds and never fabricate user trades—only real Bantler Core matches settle.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Clear Simulation Boundaries',
                  desc: 'Explicitly labeled synthetic instruments and paper balances—never misrepresented as live NSE, BSE, or NYSE executions.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-xl border border-border bg-surface shadow-card p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-ink-primary">
                      <Icon className="h-4 w-4 text-accent shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <p className="text-ink-secondary leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </section>

        {/* Future Platform Suite Roadmap */}
        <section id="roadmap" className="border-t border-border bg-surface/40">
          <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted mb-4">
              <Layers className="h-3.5 w-3.5" />
              Planned Bantler Platform Suite (Future Expansion)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                { name: 'Bantler Pro', desc: 'Multi-chart workspace & advanced conditional order types' },
                { name: 'Bantler Strategy Lab', desc: 'Deterministic backtesting & strategy evaluation' },
                { name: 'Bantler Market Replay', desc: 'Tick-by-tick historical & synthetic session replay' },
                { name: 'Bantler Risk Studio', desc: 'Factor exposure, VaR, & portfolio stress analysis' },
              ].map((item) => (
                <div key={item.name} className="rounded-xl border border-border bg-surface shadow-card px-4 py-3.5 space-y-1.5">
                  <div className="font-semibold text-ink-primary whitespace-nowrap">{item.name}</div>
                  <div className="text-[11px] text-ink-muted leading-relaxed">{item.desc}</div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* TradingView-Style Structured Multi-Column Footer + Bold Typography Signature */}
      <footer className="border-t border-border bg-surface px-4 sm:px-6 pt-10 pb-8 text-xs text-ink-muted">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div className="col-span-2 sm:col-span-1 space-y-2.5">
              <div className="flex items-center gap-2">
                <BantlerLogo variant="mark" size="sm" />
                <span className="font-semibold text-ink-primary">Bantler Financial Systems</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Simulated paper-trading &amp; analytics platform (Provisional Branding). Educational and simulation use only.
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-primary">Products</div>
              <ul className="space-y-1.5">
                <li><a href="#superchart" className="hover:text-ink-primary">Supercharts</a></li>
                <li><a href="#market-summary" className="hover:text-ink-primary">Market Summary</a></li>
                <li><a href="#platform" className="hover:text-ink-primary">Money Flow Screener</a></li>
                <li><button type="button" onClick={() => setSearchOpen(true)} className="hover:text-ink-primary">Symbol Search</button></li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-primary">Core Architecture</div>
              <ul className="space-y-1.5">
                <li><a href="#methodology" className="hover:text-ink-primary">FIFO Matching Engine</a></li>
                <li><a href="#methodology" className="hover:text-ink-primary">Append-Only Ledger</a></li>
                <li><a href="#methodology" className="hover:text-ink-primary">Seeded Simulation</a></li>
                <li><a href="#methodology" className="hover:text-ink-primary">HTTP-Only Auth</a></li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-primary">Access</div>
              <ul className="space-y-1.5">
                <li><button type="button" onClick={() => onNavigateAuth('login')} className="hover:text-ink-primary">Sign In</button></li>
                <li><button type="button" onClick={() => onNavigateAuth('register')} className="hover:text-ink-primary">Create Paper Account</button></li>
                <li><a href="#roadmap" className="hover:text-ink-primary">Platform Roadmap</a></li>
              </ul>
            </div>
          </div>

          <ScrollReveal>
            <div className="border-t border-border pt-6 text-center overflow-hidden">
              <div className="font-display font-extrabold text-ink-primary text-base sm:text-xl md:text-2xl tracking-[0.26em] uppercase">
                WHERE MARKETS MEET INTELLIGENCE.
              </div>
            </div>
          </ScrollReveal>
        </div>
      </footer>

      <SymbolSearchModal
        open={searchOpen}
        instruments={instruments}
        selectedSymbol={previewSymbol}
        onSelect={(sym) => {
          selectAndScrollToSummary(sym);
        }}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}
