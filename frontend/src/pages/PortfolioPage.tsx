import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import {
  formatCurrency,
  formatPrice,
  formatQuantity,
  formatSignedPct,
  formatTimestamp,
} from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { EquityCurveChart } from '@/components/charts/EquityCurveChart';

export function PortfolioPage({ onSelectSymbol }: { onSelectSymbol: (symbol: string) => void }) {
  const [ledgerPage, setLedgerPage] = useState(0);

  const portfolioQuery = useQuery({
    queryKey: ['portfolio'],
    queryFn: () => api.getPortfolio(),
    refetchInterval: 5000,
  });

  const ledgerQuery = useQuery({
    queryKey: ['ledger', ledgerPage],
    queryFn: () => api.getLedger(ledgerPage, 15),
    refetchInterval: 5000,
  });

  const p = portfolioQuery.data;
  const ledger = ledgerQuery.data;

  if (portfolioQuery.isError) {
    return (
      <ErrorBanner
        message="Unable to load portfolio accounting summary."
        onRetry={() => void portfolioQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Simulated Portfolio &amp; Ledger</h1>
          <p className="text-xs text-ink-secondary">
            Derived strictly from authoritative backend positions, weighted-average cost basis, and append-only cash ledger entries.
          </p>
        </div>
        {p && <Badge tone="neutral">Account {p.accountCode}</Badge>}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Equity', val: p ? formatCurrency(p.totalPortfolioValue) : null },
          { label: 'Cash Balance', val: p ? formatCurrency(p.cashBalance) : null },
          { label: 'Reserved Cash', val: p ? formatCurrency(p.reservedCash) : null },
          { label: 'Available Cash', val: p ? formatCurrency(p.availableCash) : null },
          {
            label: 'Unrealized P&L',
            val: p ? formatCurrency(p.totalUnrealizedPnl) : null,
            tone: p ? (p.totalUnrealizedPnl >= 0 ? 'text-gain' : 'text-loss') : '',
          },
          {
            label: 'Realized P&L',
            val: p ? formatCurrency(p.totalRealizedPnl) : null,
            tone: p ? (p.totalRealizedPnl >= 0 ? 'text-gain' : 'text-loss') : '',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-md border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] uppercase tracking-wider text-ink-muted">{kpi.label}</div>
            <div className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${kpi.tone ?? ''}`}>
              {kpi.val ?? <Skeleton className="h-5 w-20 mt-1" />}
            </div>
          </div>
        ))}
      </div>

      {/* Equity Curve + Allocation Visualization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card title="Equity History" subtitle="Simulated mark-to-market total equity" className="lg:col-span-8">
          <EquityCurveChart snapshots={p?.equityHistory ?? []} height={240} />
        </Card>

        <Card title="Capital Allocation" subtitle="Cash vs. simulated positions" className="lg:col-span-4">
          {!p ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-secondary">Net Return vs Initial</span>
                <span className={`font-mono font-semibold ${p.netReturnPct >= 0 ? 'text-gain' : 'text-loss'}`}>
                  {formatSignedPct(p.netReturnPct)}
                </span>
              </div>

              <div className="space-y-2 pt-1">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-ink-muted">Cash ({p.currency})</span>
                    <span className="font-mono tabular-nums">
                      {p.totalPortfolioValue > 0
                        ? ((p.cashBalance / p.totalPortfolioValue) * 100).toFixed(1)
                        : '100.0'}
                      %
                    </span>
                  </div>
                  <div className="h-2 rounded-sm bg-canvas overflow-hidden">
                    <div
                      className="h-full bg-accent"
                      style={{
                        width: `${
                          p.totalPortfolioValue > 0
                            ? Math.min(100, (p.cashBalance / p.totalPortfolioValue) * 100)
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {p.positions
                  .filter((pos) => pos.quantity > 0)
                  .map((pos) => (
                    <div key={pos.symbol}>
                      <div className="flex justify-between mb-1">
                        <span className="font-mono text-ink-primary">{pos.symbol}</span>
                        <span className="font-mono tabular-nums">{pos.weightPct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 rounded-sm bg-canvas overflow-hidden">
                        <div
                          className="h-full bg-gain"
                          style={{ width: `${Math.min(100, pos.weightPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Holdings Table */}
      <Card title="Positions & Cost Basis" bodyClassName="p-0">
        {!p ? (
          <div className="p-4">
            <Skeleton className="h-24 w-full" />
          </div>
        ) : p.positions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No positions recorded yet"
              description="Open or closed simulated positions will appear here with average cost basis and realized/unrealized P&L."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Instrument</th>
                  <th className="px-4 py-2.5 font-medium text-right">Held Qty</th>
                  <th className="px-4 py-2.5 font-medium text-right">Reserved</th>
                  <th className="px-4 py-2.5 font-medium text-right">Avg Cost</th>
                  <th className="px-4 py-2.5 font-medium text-right">Mark Price</th>
                  <th className="px-4 py-2.5 font-medium text-right">Market Value</th>
                  <th className="px-4 py-2.5 font-medium text-right">Unrealized P&amp;L</th>
                  <th className="px-4 py-2.5 font-medium text-right">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {p.positions.map((pos) => (
                  <tr key={pos.symbol} className="hover:bg-surface-elevated/40">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(pos.symbol)}
                        className="text-left hover:text-accent"
                      >
                        <div className="font-mono font-semibold">{pos.symbol}</div>
                        <div className="text-[11px] text-ink-muted">{pos.sector}</div>
                      </button>
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatQuantity(pos.quantity, 0)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-ink-muted">
                      {formatQuantity(pos.reservedQuantity, 0)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatPrice(pos.averageCostBasis, 2)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                      {formatPrice(pos.markPrice, 2)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right font-medium">
                      {formatCurrency(pos.marketValue)}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono tabular-nums text-right ${
                        pos.unrealizedPnl >= 0 ? 'text-gain' : 'text-loss'
                      }`}
                    >
                      {formatCurrency(pos.unrealizedPnl)} ({formatSignedPct(pos.unrealizedPnlPct)})
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono tabular-nums text-right ${
                        pos.realizedPnl >= 0 ? 'text-gain' : 'text-loss'
                      }`}
                    >
                      {formatCurrency(pos.realizedPnl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Append-only Cash Ledger */}
      <Card title="Append-Only Cash Ledger" subtitle="Immutable audit trail of cash and reservation movements" bodyClassName="p-0">
        {!ledger ? (
          <div className="p-4">
            <Skeleton className="h-24 w-full" />
          </div>
        ) : ledger.content.length === 0 ? (
          <div className="p-4 text-xs text-ink-muted">No ledger entries recorded.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Timestamp</th>
                    <th className="px-4 py-2.5 font-medium">Entry Type</th>
                    <th className="px-4 py-2.5 font-medium">Description</th>
                    <th className="px-4 py-2.5 font-medium text-right">Cash Delta</th>
                    <th className="px-4 py-2.5 font-medium text-right">Reserved Delta</th>
                    <th className="px-4 py-2.5 font-medium text-right">Cash After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {ledger.content.map((entry) => (
                    <tr key={entry.id} className="hover:bg-surface-elevated/40">
                      <td className="px-4 py-2 font-mono text-ink-muted whitespace-nowrap">
                        {formatTimestamp(entry.createdAt)}
                      </td>
                      <td className="px-4 py-2 font-mono text-accent">{entry.entryType}</td>
                      <td className="px-4 py-2 text-ink-secondary">{entry.description}</td>
                      <td
                        className={`px-4 py-2 font-mono tabular-nums text-right ${
                          entry.cashDelta > 0 ? 'text-gain' : entry.cashDelta < 0 ? 'text-loss' : 'text-ink-muted'
                        }`}
                      >
                        {formatCurrency(entry.cashDelta)}
                      </td>
                      <td className="px-4 py-2 font-mono tabular-nums text-right text-ink-secondary">
                        {formatCurrency(entry.reservedDelta)}
                      </td>
                      <td className="px-4 py-2 font-mono tabular-nums text-right font-medium">
                        {formatCurrency(entry.balanceAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-ink-secondary">
              <span>
                Page {ledger.number + 1} of {Math.max(1, ledger.totalPages)} ({ledger.totalElements} entries)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ledgerPage === 0}
                  onClick={() => setLedgerPage((x) => Math.max(0, x - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ledgerPage + 1 >= ledger.totalPages}
                  onClick={() => setLedgerPage((x) => x + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
