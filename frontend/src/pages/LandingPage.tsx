import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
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
import type { FlowSignal } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Badge, simulatorStatusTone, type BadgeTone } from '@/components/ui/Badge';
import { BantlerLogo, BantlerMark } from '@/components/ui/BantlerLogo';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { PriceChange } from '@/components/ui/PriceChange';
import { CandlestickChart } from '@/components/charts/CandlestickChart';
import { SymbolSearchModal } from '@/components/trading/SymbolSearchModal';

type ShowcaseTab = 'markets' | 'matching' | 'portfolio' | 'insights';

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; icon: typeof Compass }> = [
  { id: 'markets', label: 'Screener & Money Flow', icon: Compass },
  { id: 'matching', label: 'Bantler Core Engine', icon: Cpu },
  { id: 'portfolio', label: 'Portfolio & Ledger', icon: BookOpen },
  { id: 'insights', label: 'Bantler Insights', icon: BarChart3 },
];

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

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      {/* TradingView-style Clean Single-Row Navigation Header */}
      <header className="border-b border-border bg-surface sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <BantlerLogo
              title="Bantler Financial Systems"
              subtitle="Where Markets Meet Intelligence"
              size="md"
            />

            <nav className="hidden lg:flex items-center gap-5 text-xs font-medium text-ink-secondary" aria-label="Landing navigation">
              <a href="#superchart" className="hover:text-ink-primary transition-colors">Supercharts</a>
              <a href="#platform" className="hover:text-ink-primary transition-colors">Screener &amp; Flow</a>
              <a href="#methodology" className="hover:text-ink-primary transition-colors">Core Engine</a>
              <a href="#roadmap" className="hover:text-ink-primary transition-colors">Suite</a>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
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
                  className="px-2.5 sm:px-4 rounded-full"
                  onClick={() => onNavigateAuth('register')}
                >
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Start Paper Trading</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* TradingView-Inspired Hero with Subtle Editorial Depth */}
        <section className="relative overflow-hidden border-b border-border/60">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-24 h-80 opacity-40 dark:opacity-30"
            style={{
              background:
                'radial-gradient(ellipse 65% 55% at 50% 0%, var(--accent-soft), transparent 72%)',
            }}
          />

          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-8 text-center space-y-5">
            <h1 className="font-display text-4xl sm:text-6xl lg:text-[66px] font-extrabold tracking-[-0.025em] leading-[1.03] text-ink-primary">
              Look first
              <br />
              Then simulate.
            </h1>

            <p className="text-sm sm:text-lg text-ink-secondary max-w-2xl mx-auto leading-relaxed">
              The institutional charting and paper-trading workspace built on live Supercharts, Phoenix-style money flow scanners, and deterministic FIFO order matching.
            </p>

            {/* Centered Search Bar + Primary CTA (TradingView Hero Signature) */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1 max-w-2xl mx-auto">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="w-full sm:w-80 h-11 rounded-full border border-border-strong bg-surface shadow-card px-4 inline-flex items-center justify-between text-sm text-ink-secondary hover:border-accent hover:text-ink-primary transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Search className="h-4 w-4 text-accent shrink-0" />
                  <span>Search synthetic tickers...</span>
                </span>
                <span className="font-mono text-[11px] text-ink-muted hidden sm:inline">BTLX, NVRX</span>
              </button>

              {isAuthenticated ? (
                <Button size="lg" className="w-full sm:w-auto rounded-full px-6 h-11" onClick={onNavigateApp}>
                  Open Superchart Terminal
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button size="lg" className="w-full sm:w-auto rounded-full px-6 h-11" onClick={() => onNavigateAuth('register')}>
                  Create Paper Account
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 shadow-card px-3.5 py-1.5 text-[11px] text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>
                <strong>Simulated Paper-Trading Environment:</strong> Synthetic quotes, deterministic fills &amp; $100,000.00 virtual capital.
              </span>
            </div>
          </div>
        </section>

        {/* Full-Width TradingView "Where Markets Speak" Interactive Superchart Showcase */}
        <section id="superchart" className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12 space-y-4">
          {/* Instrument Selector Strip (TradingView Market Summary Tabs) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {instruments.length === 0 ? (
              <span className="text-xs text-ink-muted">Connecting to Bantler Core simulated market feed...</span>
            ) : (
              instruments.map((inst) => {
                const selected = inst.symbol === previewSymbol;
                const up = inst.changePct >= 0;
                return (
                  <button
                    key={inst.symbol}
                    type="button"
                    onClick={() => setPreviewSymbol(inst.symbol)}
                    className={clsx(
                      'shrink-0 flex-1 rounded-md border px-3 py-2 text-left transition-all min-w-[144px]',
                      selected
                        ? 'border-accent bg-surface shadow-card ring-1 ring-accent/30'
                        : 'border-border bg-surface/70 hover:border-border-strong hover:bg-surface',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-ink-primary">{inst.symbol}</span>
                      <span className={clsx('font-mono tabular-nums font-medium text-[11px]', up ? 'text-gain' : 'text-loss')}>
                        {formatSignedPct(inst.changePct)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="font-mono tabular-nums text-xs font-semibold text-ink-primary">
                        {formatPrice(inst.lastPrice, inst.priceScale)}
                      </span>
                      <span className="text-[10px] text-ink-muted truncate max-w-[84px]">{inst.sector}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Interactive Superchart + Live Order Flow Container */}
          <div className="rounded-lg border border-border-strong bg-surface overflow-hidden shadow-card">
            {/* Showcase Telemetry Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5 bg-surface-elevated/60">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex items-center gap-2 rounded-sm border border-border-strong bg-canvas px-2.5 py-1 text-xs font-mono font-bold hover:border-accent transition-colors"
                >
                  <span>{activeInstrument?.symbol ?? previewSymbol}</span>
                  <Search className="h-3 w-3 text-ink-muted" />
                </button>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-ink-primary truncate">
                    {activeInstrument?.name ?? 'Loading instrument...'}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-ink-muted ml-2">
                    • {activeInstrument?.sector ?? 'Simulated'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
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
                {activeFlow && (
                  <Badge tone={flowBadge(activeFlow.flowSignal).tone}>
                    MFI {activeFlow.moneyFlowIndex.toFixed(0)} • {flowBadge(activeFlow.flowSignal).label}
                  </Badge>
                )}
                {simQuery.data && (
                  <Badge tone={simulatorStatusTone(simQuery.data.status)}>
                    Sim {simQuery.data.status} • Tick #{simQuery.data.tickCount}
                  </Badge>
                )}
              </div>
            </div>

            {/* Chart + Live Order Book & Money Flow Split */}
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
                  height={370}
                />
              </div>

              <div className="lg:col-span-3 p-4 flex flex-col justify-between gap-4 bg-surface">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wider text-ink-secondary">
                      Live Depth &amp; Flow
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      Spread {bookQuery.data?.spread != null ? formatPrice(bookQuery.data.spread, 2) : '—'}
                    </span>
                  </div>

                  {/* Bid / Ask Book Imbalance Bar */}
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
                    <span>Net Session Flow</span>
                    <span
                      className={clsx(
                        'font-mono font-semibold',
                        (activeFlow?.netMoneyFlowNotional ?? 0) >= 0 ? 'text-gain' : 'text-loss',
                      )}
                    >
                      {activeFlow
                        ? `${activeFlow.netMoneyFlowNotional >= 0 ? '+' : ''}${formatCompactNumber(activeFlow.netMoneyFlowNotional)}`
                        : '—'}
                    </span>
                  </div>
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
        </section>

        {/* Live Market Screener, Capital Flow & Platform Architecture */}
        <section id="platform" className="border-t border-border bg-surface/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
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

            {activeTab === 'markets' && (
              <div className="space-y-4">
                {/* Live Sector Capital Flow Strip */}
                {sectorSummaries.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                    {sectorSummaries.map((sec) => {
                      const pos = sec.netMoneyFlowNotional >= 0;
                      return (
                        <button
                          key={sec.sector}
                          type="button"
                          onClick={() => setPreviewSymbol(sec.leaderSymbol)}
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

                <div className="rounded-md border border-border bg-surface shadow-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink-primary">
                      Phoenix-Style Live Money Flow Screener (8 Synthetic Instruments)
                    </span>
                    <span className="text-ink-muted">Click any instrument row to chart above</span>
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
                              onClick={() => setPreviewSymbol(inst.symbol)}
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
              </div>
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
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex items-center gap-5 rounded-lg border border-border bg-surface shadow-card p-5">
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
                  <div key={item.title} className="rounded-md border border-border bg-surface shadow-card p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-ink-primary">
                      <Icon className="h-4 w-4 text-accent shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <p className="text-ink-secondary leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Future Platform Suite Roadmap */}
        <section id="roadmap" className="border-t border-border bg-surface/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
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
                <div key={item.name} className="rounded-md border border-border bg-surface shadow-card px-4 py-3.5 space-y-1.5">
                  <div className="font-semibold text-ink-primary whitespace-nowrap">{item.name}</div>
                  <div className="text-[11px] text-ink-muted leading-relaxed">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface px-4 sm:px-6 py-6 text-xs text-ink-muted">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BantlerLogo variant="mark" size="sm" />
            <span>
              Bantler Financial Systems — Simulated Paper-Trading &amp; Analytics Platform (Provisional Branding)
            </span>
          </div>
          <span>Educational &amp; Simulation Use Only</span>
        </div>
      </footer>

      <SymbolSearchModal
        open={searchOpen}
        instruments={instruments}
        selectedSymbol={previewSymbol}
        onSelect={setPreviewSymbol}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}
