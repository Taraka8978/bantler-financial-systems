import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { api, ApiClientError } from '@/lib/apiClient';
import { formatCurrency, formatPrice, formatQuantity, formatTimestamp } from '@/lib/format';
import type { Order, OrderStatus } from '@/types/api';
import { Badge, orderStatusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { useToast } from '@/components/ui/ToastProvider';

export function OrdersTradesPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'orders' | 'trades'>('orders');
  const [symbolFilter, setSymbolFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
  const [page, setPage] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const ordersQuery = useQuery({
    queryKey: ['orders', 'list', symbolFilter, statusFilter, page],
    queryFn: () =>
      api.listOrders({
        symbol: symbolFilter.trim() || undefined,
        status: statusFilter,
        page,
        size: 15,
      }),
    enabled: tab === 'orders',
  });

  const tradesQuery = useQuery({
    queryKey: ['trades', 'list', symbolFilter, page],
    queryFn: () =>
      api.listTrades({
        symbol: symbolFilter.trim() || undefined,
        page,
        size: 15,
      }),
    enabled: tab === 'trades',
  });

  const orderDetailQuery = useQuery({
    queryKey: ['order-detail', selectedOrderId],
    queryFn: () => api.getOrder(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => api.cancelOrder(orderId),
    onSuccess: (cancelled) => {
      setCancelTarget(null);
      pushToast({
        tone: 'info',
        title: `Order Cancelled (${cancelled.symbol})`,
        description: `Order ${cancelled.clientOrderId} cancelled cleanly.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      void queryClient.invalidateQueries({ queryKey: ['order-detail', cancelled.id] });
    },
    onError: (err: unknown) => {
      setCancelTarget(null);
      const msg = err instanceof ApiClientError ? err.message : 'Unable to cancel order.';
      pushToast({ tone: 'error', title: 'Cancellation Error', description: msg });
    },
  });

  const ordersPage = ordersQuery.data;
  const tradesPage = tradesQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Orders &amp; Execution Ledger</h1>
          <p className="text-xs text-ink-secondary">
            Complete audit history of open, filled, partially filled, cancelled, and rejected orders plus settled trades.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => {
              setTab('orders');
              setPage(0);
            }}
            className={clsx(
              'px-3 py-1 rounded-sm text-xs font-medium transition-colors',
              tab === 'orders' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary',
            )}
          >
            Orders
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('trades');
              setPage(0);
            }}
            className={clsx(
              'px-3 py-1 rounded-sm text-xs font-medium transition-colors',
              tab === 'trades' ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted hover:text-ink-primary',
            )}
          >
            Trade Executions
          </button>
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Filter by Symbol"
            placeholder="e.g. BTLX, NVRX"
            value={symbolFilter}
            onChange={(e) => {
              setSymbolFilter(e.target.value);
              setPage(0);
            }}
          />
          {tab === 'orders' && (
            <Select
              label="Order Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as OrderStatus | '');
                setPage(0);
              }}
            >
              <option value="">All Statuses</option>
              <option value="NEW">NEW</option>
              <option value="PARTIALLY_FILLED">PARTIALLY_FILLED</option>
              <option value="FILLED">FILLED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="REJECTED">REJECTED</option>
            </Select>
          )}
        </div>
      </Card>

      {tab === 'orders' ? (
        <Card bodyClassName="p-0">
          {ordersQuery.isError ? (
            <div className="p-4">
              <ErrorBanner message="Failed to load order history." onRetry={() => void ordersQuery.refetch()} />
            </div>
          ) : ordersQuery.isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : !ordersPage || ordersPage.content.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No orders match the current filter"
                description="Orders submitted in the Bantler Markets terminal appear here with full event traceability."
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Created</th>
                      <th className="px-4 py-2.5 font-medium">Symbol</th>
                      <th className="px-4 py-2.5 font-medium">Side / Type</th>
                      <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                      <th className="px-4 py-2.5 font-medium text-right">Filled</th>
                      <th className="px-4 py-2.5 font-medium text-right">Limit / Avg Fill</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {ordersPage.content.map((order) => (
                      <tr key={order.id} className="hover:bg-surface-elevated/40">
                        <td className="px-4 py-2.5 font-mono text-ink-muted whitespace-nowrap">
                          {formatTimestamp(order.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{order.symbol}</td>
                        <td className="px-4 py-2.5">
                          <span className={order.side === 'BUY' ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                            {order.side}
                          </span>{' '}
                          <span className="text-ink-muted">{order.orderType}</span>
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          {formatQuantity(order.quantity, 0)}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          {formatQuantity(order.filledQuantity, 0)}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          {order.limitPrice ? formatPrice(order.limitPrice, 2) : 'MKT'}
                          {order.averageFillPrice && (
                            <span className="text-ink-muted ml-1.5">
                              / {formatPrice(order.averageFillPrice, 2)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone={orderStatusTone(order.status)}>{order.status}</Badge>
                          {order.rejectionReason && (
                            <div className="text-[11px] text-loss mt-0.5 max-w-xs truncate" title={order.rejectionReason}>
                              {order.rejectionReason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedOrderId(order.id)}
                            >
                              Events
                            </Button>
                            {(order.status === 'NEW' || order.status === 'PARTIALLY_FILLED') && (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setCancelTarget(order)}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-ink-secondary">
                <span>
                  Page {ordersPage.number + 1} of {Math.max(1, ordersPage.totalPages)} ({ordersPage.totalElements} orders)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page + 1 >= ordersPage.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      ) : (
        <Card bodyClassName="p-0">
          {tradesQuery.isError ? (
            <div className="p-4">
              <ErrorBanner message="Failed to load trade executions." onRetry={() => void tradesQuery.refetch()} />
            </div>
          ) : tradesQuery.isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : !tradesPage || tradesPage.content.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No trade executions yet"
                description="Matched executions from your simulated orders will be recorded permanently here."
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-canvas/60 text-[11px] uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Executed At</th>
                      <th className="px-4 py-2.5 font-medium">Symbol</th>
                      <th className="px-4 py-2.5 font-medium">Side</th>
                      <th className="px-4 py-2.5 font-medium text-right">Quantity</th>
                      <th className="px-4 py-2.5 font-medium text-right">Execution Price</th>
                      <th className="px-4 py-2.5 font-medium text-right">Notional</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {tradesPage.content.map((trade) => (
                      <tr key={trade.id} className="hover:bg-surface-elevated/40">
                        <td className="px-4 py-2.5 font-mono text-ink-muted whitespace-nowrap">
                          {formatTimestamp(trade.executedAt)}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{trade.symbol}</td>
                        <td className="px-4 py-2.5">
                          <span className={trade.accountSide === 'BUY' ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                            {trade.accountSide}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          {formatQuantity(trade.quantity, 0)}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          {formatPrice(trade.executionPrice, 2)}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right font-medium">
                          {formatCurrency(trade.notional)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-ink-secondary">
                <span>
                  Page {tradesPage.number + 1} of {Math.max(1, tradesPage.totalPages)} ({tradesPage.totalElements} trades)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page + 1 >= tradesPage.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      )}

      {/* Order Events Modal */}
      <Modal
        open={Boolean(selectedOrderId)}
        title="Order Event Audit Trail"
        onClose={() => setSelectedOrderId(null)}
        footer={
          <Button variant="secondary" onClick={() => setSelectedOrderId(null)}>
            Close
          </Button>
        }
      >
        {orderDetailQuery.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : orderDetailQuery.data ? (
          <div className="space-y-3 text-xs">
            <div className="rounded-md border border-border bg-canvas p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-ink-muted">Client Order ID</span>
                <span className="font-mono text-ink-primary">{orderDetailQuery.data.clientOrderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Current Status</span>
                <Badge tone={orderStatusTone(orderDetailQuery.data.status)}>{orderDetailQuery.data.status}</Badge>
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {orderDetailQuery.data.events.map((ev) => (
                <div key={ev.id} className="rounded-sm border border-border bg-canvas/70 p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-accent">{ev.eventType}</span>
                    <span className="font-mono text-[11px] text-ink-muted">{formatTimestamp(ev.occurredAt)}</span>
                  </div>
                  <div className="text-ink-secondary">{ev.reason || ev.newStatus}</div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    Filled: {ev.filledQuantity} • Remaining: {ev.remainingQuantity}
                    {ev.price !== null ? ` • Price: ${formatPrice(ev.price, 2)}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        title="Confirm Order Cancellation"
        onClose={() => setCancelTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep Order
            </Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
            >
              Cancel Remaining Quantity
            </Button>
          </>
        }
      >
        {cancelTarget && (
          <p className="text-xs">
            Cancel remaining <strong className="font-mono">{cancelTarget.remainingQuantity}</strong> units of{' '}
            <strong className="font-mono">{cancelTarget.symbol}</strong>? Prior executions are preserved.
          </p>
        )}
      </Modal>
    </div>
  );
}
