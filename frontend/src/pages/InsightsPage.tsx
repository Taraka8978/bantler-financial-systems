import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import { formatCompactNumber, formatCurrency, formatPrice, formatSignedPct } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';

export function InsightsPage({ onSelectSymbol }: { onSelectSymbol: (symbol: string) => void }) {
  const insightsQuery = useQuery({
    queryKey: ['insights'],
    queryFn: () => api.getInsights(),
    refetchInterval: 6000,
  });

  const report = insightsQuery.data;

  if (insightsQuery.isError) {
    return (
      <ErrorBanner
        message="Unable to load Bantler Insights analytics."
        onRetry={() => void insightsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Bantler Insights — Execution &amp; Exposure Analytics</h1>
          <p className="text-xs text-ink-secondary">
            Explainable metrics computed from your simulated order lifecycle, executions, and portfolio exposure. Historical simulation metrics do not predict future returns.
          </p>
        </div>
        {report && (
          <Badge
            tone={
              report.concentrationRiskLevel === 'HIGH'
                ? 'loss'
                : report.concentrationRiskLevel === 'MODERATE'
                  ? 'warn'
                  : 'gain'
            }
          >
            Concentration: {report.concentrationRiskLevel}
          </Badge>
        )}
      </div>

      {/* Execution & Risk KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Quantity Fill Rate', val: report ? `${report.fillRatePct.toFixed(2)}%` : null },
          { label: 'Avg Exec Price', val: report ? formatCurrency(report.averageExecutionPrice) : null },
          {
            label: 'Avg Slippage',
            val: report ? `${report.averageSlippageBps.toFixed(2)} bps` : null,
          },
          { label: 'Traded Notional', val: report ? formatCurrency(report.totalTradedNotional) : null },
          {
            label: 'Invested / Cash',
            val: report
              ? `${report.investedExposurePct.toFixed(1)}% / ${report.cashExposurePct.toFixed(1)}%`
              : null,
          },
        ].map((item) => (
          <div key={item.label} className="rounded-md border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] uppercase tracking-wider text-ink-muted">{item.label}</div>
            <div className="font-mono tabular-nums text-base font-semibold mt-0.5">
              {item.val ?? <Skeleton className="h-5 w-20 mt-1" />}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Order Lifecycle Breakdown */}
        <Card title="Order Lifecycle Funnel" className="lg:col-span-5">
          {!report ? (
            <Skeleton className="h-36 w-full" />
          ) : (
            <div className="space-y-3 text-xs">
              {[
                { label: 'Total Submitted Orders', count: report.totalOrders, tone: 'bg-accent' },
                { label: 'Filled Orders', count: report.filledOrders, tone: 'bg-gain' },
                { label: 'Partially Filled', count: report.partiallyFilledOrders, tone: 'bg-accent' },
                { label: 'Cancelled', count: report.cancelledOrders, tone: 'bg-warn' },
                { label: 'Rejected', count: report.rejectedOrders, tone: 'bg-loss' },
              ].map((row) => {
                const pct = report.totalOrders > 0 ? (row.count / report.totalOrders) * 100 : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between mb-1">
                      <span className="text-ink-secondary">{row.label}</span>
                      <span className="font-mono tabular-nums font-medium">{row.count}</span>
                    </div>
                    <div className="h-1.5 rounded-sm bg-canvas overflow-hidden">
                      <div className={`h-full ${row.tone}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Sector Exposure */}
        <Card title="Sector Exposure Breakdown" className="lg:col-span-7">
          {!report ? (
            <Skeleton className="h-36 w-full" />
          ) : report.sectorAllocations.length === 0 ? (
            <p className="text-xs text-ink-muted py-6 text-center">
              No active sector positions held. Portfolio is currently 100% simulated cash.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {report.sectorAllocations.map((sec) => (
                <div key={sec.sector}>
                  <div className="flex justify-between mb-1">
                    <span className="text-ink-primary font-medium">{sec.sector}</span>
                    <span className="font-mono tabular-nums text-ink-secondary">
                      {formatCurrency(sec.marketValue)} ({sec.weightPct.toFixed(2)}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-sm bg-canvas overflow-hidden">
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${Math.min(100, sec.weightPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Market Movers & Volume Trends */}
      <Card title="Simulated Market Movers & Liquidity" bodyClassName="p-0">
        {!report ? (
          <div className="p-4">
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Instrument</th>
                  <th className="px-4 py-2.5 font-medium">Sector</th>
                  <th className="px-4 py-2.5 font-medium text-right">Session Open</th>
                  <th className="px-4 py-2.5 font-medium text-right">Last Price</th>
                  <th className="px-4 py-2.5 font-medium text-right">Session Return</th>
                  <th className="px-4 py-2.5 font-medium text-right">24h Volume</th>
                  <th className="px-4 py-2.5 font-medium text-right">Target Spread</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {report.marketMovers.map((m) => (
                  <tr key={m.symbol} className="hover:bg-surface-elevated/40">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(m.symbol)}
                        className="font-mono font-semibold hover:text-accent"
                      >
                        {m.symbol}
                      </button>
                      <span className="text-ink-muted ml-2">{m.name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary">{m.sector}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatPrice(m.openPrice, 2)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatPrice(m.lastPrice, 2)}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono tabular-nums text-right font-medium ${
                        m.periodReturnPct >= 0 ? 'text-gain' : 'text-loss'
                      }`}
                    >
                      {formatSignedPct(m.periodReturnPct)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatCompactNumber(m.volume24h)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-ink-muted">
                      {m.spreadBps.toFixed(1)} bps
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Transparent Formulas */}
      {report && (
        <Card title="Metric Definitions & Formulas" subtitle="Explicit calculation specifications">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {report.methodology.map((m) => (
              <div key={m.name} className="rounded-md border border-border bg-canvas p-3 space-y-1">
                <div className="font-semibold text-ink-primary">{m.name}</div>
                <div className="font-mono text-[11px] text-accent break-all">{m.formula}</div>
                <div className="text-ink-secondary">{m.description}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
