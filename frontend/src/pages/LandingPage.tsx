import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Compass,
  Cpu,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatPrice, formatSignedPct } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Badge, simulatorStatusTone } from '@/components/ui/Badge';
import { BantlerLogo } from '@/components/ui/BantlerLogo';
import { PriceChange } from '@/components/ui/PriceChange';
import { MiniMarketChart } from '@/components/charts/MiniMarketChart';

type ShowcaseTab = 'markets' | 'matching' | 'portfolio' | 'insights';

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; icon: typeof Compass }> = [
  { id: 'markets', label: 'Markets & Watchlists', icon: Compass },
  { id: 'matching', label: 'Bantler Core Engine', icon: Cpu },
  { id: 'portfolio', label: 'Portfolio & Ledger', icon: BookOpen },
  { id: 'insights', label: 'Bantler Insights', icon: BarChart3 },
];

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
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('markets');

  const instrumentsQuery = useQuery({
    queryKey: ['public-instruments'],
    queryFn: () => api.listInstruments(),
    refetchInterval: 5000,
  });

  const simQuery = useQuery({
    queryKey: ['simulator-status'],
    queryFn: () => api.getSimulatorStatus(),
    refetchInterval: 5000,
  });

  const bookQuery = useQuery({
    queryKey: ['public-orderbook', previewSymbol],
    queryFn: () => api.getOrderBook(previewSymbol, 5),
    refetchInterval: 5000,
  });

  const candlesQuery = useQuery({
    queryKey: ['public-candles', previewSymbol],
    queryFn: () => api.getCandles(previewSymbol, '1m'),
    refetchInterval: 6000,
  });

  const instruments = instrumentsQuery.data ?? [];
  const activeInstrument =
    instruments.find((i) => i.symbol === previewSymbol) ?? instruments[0];

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      {/* Top Sticky Bar */}
      <header className="border-b border-border bg-surface/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <BantlerLogo
            title="Bantler Financial Systems"
            subtitle="Where Markets Meet Intelligence"
            size="md"
          />

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-ink-secondary">
            <a href="#preview" className="hover:text-ink-primary transition-colors">Live Preview</a>
            <a href="#platform" className="hover:text-ink-primary transition-colors">Platform</a>
            <a href="#methodology" className="hover:text-ink-primary transition-colors">Trust &amp; Security</a>
            <a href="#roadmap" className="hover:text-ink-primary transition-colors">Roadmap</a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
                  className="px-2.5 sm:px-3.5"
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

      {/* Paper-Trading Notice */}
      <div className="border-b border-border bg-surface-elevated/60 px-3 sm:px-4 py-2 text-center text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
          <span>
            <strong>Simulated Paper-Trading Environment:</strong> All instruments, quotes, order books, and executions are synthetic. Bantler does not execute real trades or manage real funds.
          </span>
        </span>
      </div>

      {/* Interactive Live Market Ticker Strip */}
      <div className="border-b border-border bg-surface/50">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted shrink-0 pr-2 border-r border-border hidden xl:inline">
            Feed
          </span>
          {instruments.length === 0 ? (
            <span className="text-xs text-ink-muted">Connecting to Bantler Core simulated market feed...</span>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              {instruments.map((inst) => {
                const selected = inst.symbol === previewSymbol;
                const up = inst.changePct >= 0;
                return (
                  <button
                    key={inst.symbol}
                    type="button"
                    onClick={() => setPreviewSymbol(inst.symbol)}
                    className={clsx(
                      'shrink-0 inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[11px] transition-colors',
                      selected
                        ? 'border-accent bg-accent-soft text-ink-primary'
                        : 'border-border bg-canvas/70 text-ink-secondary hover:border-border-strong hover:text-ink-primary',
                    )}
                  >
                    <span className="font-mono font-semibold">{inst.symbol}</span>
                    <span className="font-mono tabular-nums text-ink-primary">
                      {formatPrice(inst.lastPrice, inst.priceScale)}
                    </span>
                    <span className={clsx('font-mono tabular-nums', up ? 'text-gain' : 'text-loss')}>
                      {formatSignedPct(inst.changePct)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <main className="flex-1">
        {/* Hero Section + Live Interactive Terminal Preview */}
        <section id="preview" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface px-3 py-1 text-[11px] font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              Bantler Markets v1 • Powered by Bantler Core
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.1] text-ink-primary">
              Precision simulated markets. Real order-matching intelligence.
            </h1>

            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-xl">
              Explore synthetic instruments, route limit and market orders through Bantler Core&apos;s deterministic FIFO order book, inspect live market depth, and audit portfolio P&amp;L against an append-only ledger.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Button size="lg" onClick={onNavigateApp}>
                  Launch Bantler Markets
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <>
                  <Button size="lg" onClick={() => onNavigateAuth('register')}>
                    Create Paper Account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button variant="secondary" size="lg" onClick={() => onNavigateAuth('login')}>
                    Sign In to Workspace
                  </Button>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-5 border-t border-border">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Matching</div>
                <div className="text-sm font-semibold mt-0.5">Price-Time FIFO</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Arithmetic</div>
                <div className="text-sm font-semibold mt-0.5 font-mono">BigDecimal Exact</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Accounting</div>
                <div className="text-sm font-semibold mt-0.5">Append-Only Ledger</div>
              </div>
            </div>
          </div>

          {/* Interactive Flagship Terminal Preview */}
          <div className="lg:col-span-6 min-w-0">
            <div className="rounded-lg border border-border-strong bg-surface overflow-hidden shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 bg-surface-elevated">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Activity className="h-3.5 w-3.5 text-accent" />
                  <span>Live Bantler Core Terminal Preview</span>
                </div>
                {simQuery.data && (
                  <Badge tone={simulatorStatusTone(simQuery.data.status)}>
                    Sim {simQuery.data.status} • Tick #{simQuery.data.tickCount}
                  </Badge>
                )}
              </div>

              <div className="p-4 space-y-4">
                {/* Symbol Header + Selector */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-bold">
                        {activeInstrument?.symbol ?? previewSymbol}
                      </span>
                      <Badge tone="neutral">{activeInstrument?.sector ?? 'Simulated'}</Badge>
                    </div>
                    <div className="text-xs text-ink-secondary truncate mt-0.5">
                      {activeInstrument?.name ?? 'Loading synthetic instrument...'}
                    </div>
                  </div>
                  {activeInstrument && (
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-lg font-bold">
                        {formatPrice(activeInstrument.lastPrice, activeInstrument.priceScale)}
                      </div>
                      <PriceChange
                        change={activeInstrument.change}
                        changePct={activeInstrument.changePct}
                        priceScale={activeInstrument.priceScale}
                      />
                    </div>
                  )}
                </div>

                {/* Real Interactive Lightweight Chart */}
                <MiniMarketChart
                  candles={candlesQuery.data ?? []}
                  positive={(activeInstrument?.changePct ?? 0) >= 0}
                  priceScale={activeInstrument?.priceScale ?? 2}
                  loading={candlesQuery.isLoading}
                  height={175}
                />

                {/* Live Order Book Depth Comparison */}
                <div className="rounded-md border border-border bg-canvas p-3">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-medium text-ink-secondary">
                      {previewSymbol} Order Book Depth (Top 4)
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      Spread {bookQuery.data?.spread != null ? formatPrice(bookQuery.data.spread, 2) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 font-mono tabular-nums text-xs">
                    <div>
                      <div className="text-[10px] font-sans uppercase tracking-wider text-ink-muted mb-1">
                        Best Bids
                      </div>
                      {(bookQuery.data?.bids ?? []).slice(0, 4).map((lvl) => (
                        <div key={`b-${lvl.price}`} className="flex justify-between py-0.5 text-gain">
                          <span>{formatPrice(lvl.price, 2)}</span>
                          <span className="text-ink-secondary">{lvl.totalQuantity}</span>
                        </div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[10px] font-sans uppercase tracking-wider text-ink-muted mb-1">
                        Best Asks
                      </div>
                      {(bookQuery.data?.asks ?? []).slice(0, 4).map((lvl) => (
                        <div key={`a-${lvl.price}`} className="flex justify-between py-0.5 text-loss">
                          <span>{formatPrice(lvl.price, 2)}</span>
                          <span className="text-ink-secondary">{lvl.totalQuantity}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-ink-muted">
                    Starting virtual allocation: <strong className="text-ink-primary font-mono">$100,000.00</strong>
                  </span>
                  <Button
                    size="sm"
                    onClick={() => (isAuthenticated ? onNavigateApp() : onNavigateAuth('register'))}
                  >
                    Simulate {previewSymbol} Order
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Product Capabilities Tour */}
        <section id="platform" className="border-t border-border bg-surface/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  Engineered as a cohesive financial platform
                </h2>
                <p className="text-xs sm:text-sm text-ink-secondary mt-1 max-w-xl">
                  Every price tick, book level, order execution, and P&amp;L calculation runs against authoritative backend persistence—never frontend approximations.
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
              <div className="rounded-md border border-border bg-surface overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink-primary">
                    Simulated Markets Snapshot (8 Synthetic Instruments)
                  </span>
                  <span className="text-ink-muted">Click any symbol to preview above</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Instrument</th>
                        <th className="px-4 py-2.5 font-medium">Sector</th>
                        <th className="px-4 py-2.5 font-medium text-right">Last Price</th>
                        <th className="px-4 py-2.5 font-medium text-right">Session Move</th>
                        <th className="px-4 py-2.5 font-medium text-right">24h Vol</th>
                        <th className="px-4 py-2.5 font-medium text-right">Spread</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {instruments.map((inst) => (
                        <tr
                          key={inst.symbol}
                          onClick={() => setPreviewSymbol(inst.symbol)}
                          className="hover:bg-surface-elevated/40 cursor-pointer transition-colors"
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
                          <td className="px-4 py-2.5 font-mono tabular-nums text-right text-ink-secondary">
                            {formatCompactNumber(inst.volume24h)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-right text-ink-muted">
                            {inst.baseSpreadBps.toFixed(1)} bps
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                  <div key={card.title} className="rounded-md border border-border bg-surface p-5 space-y-2">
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
                  <div key={card.title} className="rounded-md border border-border bg-surface p-5 space-y-2">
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
                  <div key={card.title} className="rounded-md border border-border bg-surface p-5 space-y-2">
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
            <div className="lg:col-span-5 flex items-center gap-5 rounded-lg border border-border bg-surface p-5">
              <img
                src="/bantler-brand-mark.jpg"
                alt="Bantler Financial Systems Emblem"
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-md border border-border-strong object-cover shrink-0"
              />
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
                  <div key={item.title} className="rounded-md border border-border bg-surface p-4 space-y-1.5">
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
                <div key={item.name} className="rounded-md border border-border bg-canvas px-4 py-3.5 flex flex-col justify-between gap-1.5">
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
    </div>
  );
}
