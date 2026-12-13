import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Cpu,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/apiClient';
import { formatPrice, formatSignedPct } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Badge, simulatorStatusTone } from '@/components/ui/Badge';
import { clsx } from 'clsx';

export function LandingPage({
  isAuthenticated,
  onNavigateAuth,
  onNavigateApp,
}: {
  isAuthenticated: boolean;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onNavigateApp: () => void;
}) {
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
    queryKey: ['public-orderbook', 'BTLX'],
    queryFn: () => api.getOrderBook('BTLX', 5),
    refetchInterval: 5000,
  });

  const instruments = instrumentsQuery.data ?? [];
  const primary = instruments.find((i) => i.symbol === 'BTLX') ?? instruments[0];

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-border bg-surface/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 shrink-0 rounded-md border border-border-strong bg-surface-elevated flex items-center justify-center font-bold text-sm tracking-tight">
              B<span className="text-accent">.</span>
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold tracking-tight leading-none truncate">
                Bantler Financial Systems
              </div>
              <div className="hidden sm:block text-[11px] text-ink-muted mt-0.5 truncate">
                Where Markets Meet Intelligence
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-ink-secondary">
            <a href="#platform" className="hover:text-ink-primary transition-colors">Platform</a>
            <a href="#methodology" className="hover:text-ink-primary transition-colors">Methodology</a>
            <a href="#roadmap" className="hover:text-ink-primary transition-colors">Roadmap</a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAuthenticated ? (
              <Button size="sm" onClick={onNavigateApp}>
                Terminal
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="px-2 sm:px-3" onClick={() => onNavigateAuth('login')}>
                  Sign In
                </Button>
                <Button size="sm" className="px-2.5 sm:px-3" onClick={() => onNavigateAuth('register')}>
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Start Paper Trading</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Disclaimer Ribbon */}
      <div className="border-b border-border bg-surface-elevated/60 px-4 py-2 text-center text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
          <span>
            <strong>Simulated Paper-Trading Environment:</strong> All instruments, quotes, order books, and executions are synthetic. Bantler does not execute real trades or manage real funds.
          </span>
        </span>
      </div>

      {/* Hero + Live Engine Preview */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Bantler Markets v1 • Powered by Bantler Core
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] text-ink-primary">
              Institutional-grade market simulation, built on real matching mechanics.
            </h1>

            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-xl">
              Explore synthetic financial markets, route limit and market orders through Bantler Core&apos;s deterministic FIFO order book, inspect every execution event, and audit portfolio P&amp;L against an append-only ledger.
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-border">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Matching</div>
                <div className="text-sm font-semibold mt-0.5">Price-Time FIFO</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Arithmetic</div>
                <div className="text-sm font-semibold mt-0.5 font-mono">BigDecimal</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">Accounting</div>
                <div className="text-sm font-semibold mt-0.5">Append-Only Ledger</div>
              </div>
            </div>
          </div>

          {/* Live UI Component Preview backed by actual API state */}
          <div className="lg:col-span-6">
            <div className="rounded-lg border border-border-strong bg-surface overflow-hidden shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 bg-surface-elevated">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Activity className="h-3.5 w-3.5 text-accent" />
                  <span>Live Bantler Core Feed</span>
                </div>
                {simQuery.data && (
                  <Badge tone={simulatorStatusTone(simQuery.data.status)}>
                    Sim {simQuery.data.status} • Tick #{simQuery.data.tickCount}
                  </Badge>
                )}
              </div>

              <div className="p-4 space-y-4">
                {/* Instrument Snapshot */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {instruments.slice(0, 4).map((inst) => (
                    <div
                      key={inst.symbol}
                      className="rounded-sm border border-border bg-canvas px-3 py-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold">{inst.symbol}</span>
                        <span
                          className={clsx(
                            'font-mono tabular-nums text-[11px]',
                            inst.changePct >= 0 ? 'text-gain' : 'text-loss',
                          )}
                        >
                          {formatSignedPct(inst.changePct)}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-sm font-semibold mt-1">
                        {formatPrice(inst.lastPrice, inst.priceScale)}
                      </div>
                    </div>
                  ))}
                  {instruments.length === 0 && (
                    <div className="col-span-4 text-xs text-ink-muted py-4 text-center">
                      Connecting to Bantler Core market feed...
                    </div>
                  )}
                </div>

                {/* Live BTLX Order Book Preview */}
                <div className="rounded-md border border-border bg-canvas p-3">
                  <div className="flex items-center justify-between text-xs mb-2.5">
                    <span className="font-medium text-ink-secondary">
                      {primary ? `${primary.symbol} — ${primary.name}` : 'BTLX Order Book'}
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
              </div>
            </div>
          </div>
        </section>

        {/* Platform Architecture */}
        <section id="platform" className="border-t border-border bg-surface/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-2xl mb-8">
              <h2 className="text-xl font-semibold tracking-tight">Engineered as a real financial system</h2>
              <p className="text-sm text-ink-secondary mt-1.5">
                Every trade notification, book update, and portfolio valuation comes from transactional backend execution—never frontend math.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-md border border-border bg-surface p-5 space-y-2.5">
                <Cpu className="h-5 w-5 text-accent" />
                <h3 className="text-sm font-semibold">Bantler Core Matching Engine</h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Pure Java price-time FIFO limit order book supporting partial fills, multi-level market sweeps, tick/lot enforcement, and idempotent client order IDs.
                </p>
              </div>
              <div className="rounded-md border border-border bg-surface p-5 space-y-2.5">
                <BookOpen className="h-5 w-5 text-accent" />
                <h3 className="text-sm font-semibold">Authoritative Ledger &amp; P&amp;L</h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Strict cash and asset reservations prevent double-spending. Weighted-average cost basis, realized P&amp;L, and unrealized P&amp;L reconcile against an append-only ledger.
                </p>
              </div>
              <div className="rounded-md border border-border bg-surface p-5 space-y-2.5">
                <BarChart3 className="h-5 w-5 text-accent" />
                <h3 className="text-sm font-semibold">Bantler Insights Analytics</h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Explainable execution metrics—fill rates, submit-to-fill slippage in basis points, sector concentration, and transparent formulas.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Trust & Methodology */}
        <section id="methodology" className="border-t border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                <Lock className="h-3.5 w-3.5" />
                Trust &amp; Simulation Boundaries
              </div>
              <h2 className="text-xl font-semibold tracking-tight">Deterministic, auditable, explicitly simulated</h2>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                Bantler separates seeded market-data generation from actual matching executions. Market ticks never fabricate completed user trades—your orders only fill when matched against resting liquidity on Bantler Core.
              </p>
            </div>
            <div className="rounded-md border border-border bg-surface p-5 space-y-2.5 text-xs text-ink-secondary">
              <div className="font-semibold text-ink-primary">Core MVP Safeguards</div>
              <ul className="space-y-1.5 list-disc pl-4">
                <li>HTTP-only signed session cookies with CSRF protection and BCrypt password hashing.</li>
                <li>Server-side pessimistic transaction locks prevent race conditions and duplicate fills.</li>
                <li>Long-only simulated accounts in MVP; market orders never invent synthetic liquidity.</li>
                <li>Zero live brokerage connectivity, real capital custody, or investment advice.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Future Product Architecture */}
        <section id="roadmap" className="border-t border-border bg-surface/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted mb-4">
              <Layers className="h-3.5 w-3.5" />
              Planned Bantler Platform Suite (Future Expansion)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              {[
                { name: 'Bantler Pro', desc: 'Multi-chart workspace & advanced order types' },
                { name: 'Bantler Strategy Lab', desc: 'Deterministic backtesting & strategy evaluation' },
                { name: 'Bantler Market Replay', desc: 'Historical & synthetic session replay' },
                { name: 'Bantler Risk Studio', desc: 'Factor exposure & portfolio stress analysis' },
              ].map((item) => (
                <div key={item.name} className="rounded-md border border-border bg-canvas px-3.5 py-3 flex flex-col justify-between gap-1.5">
                  <div className="font-semibold text-ink-primary whitespace-nowrap">{item.name}</div>
                  <div className="text-[11px] text-ink-muted leading-relaxed">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface px-4 sm:px-6 py-5 text-xs text-ink-muted">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Bantler Financial Systems — Simulated Paper-Trading &amp; Analytics Platform (Provisional Branding)</span>
          <span>Educational &amp; Simulation Use Only</span>
        </div>
      </footer>
    </div>
  );
}
