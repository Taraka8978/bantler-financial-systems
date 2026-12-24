import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import type {
  Instrument,
  Order,
  OrderBookSnapshot,
  OrderSide,
  OrderType,
  PortfolioSummary,
} from '@/types/api';
import { api, ApiClientError } from '@/lib/apiClient';
import { formatCurrency, formatPrice, formatQuantity } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ErrorBanner } from '@/components/ui/FeedbackStates';
import { useToast } from '@/components/ui/ToastProvider';

function isMultipleOf(value: number, step: number): boolean {
  if (step <= 0) return true;
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6;
}

export function OrderEntryPanel({
  instrument,
  orderBook,
  portfolio,
  suggestedPrice,
  orderIntent,
}: {
  instrument: Instrument;
  orderBook?: OrderBookSnapshot;
  portfolio?: PortfolioSummary;
  suggestedPrice?: number | null;
  orderIntent?: { side: OrderSide; quantity?: number; nonce: number } | null;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('LIMIT');
  const [quantityInput, setQuantityInput] = useState('5');
  const [limitPriceInput, setLimitPriceInput] = useState(() =>
    instrument.lastPrice.toFixed(instrument.priceScale),
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    setLimitPriceInput(instrument.lastPrice.toFixed(instrument.priceScale));
    setSubmitError(null);
  }, [instrument.symbol, instrument.priceScale]);

  useEffect(() => {
    if (suggestedPrice !== null && suggestedPrice !== undefined) {
      setOrderType('LIMIT');
      setLimitPriceInput(suggestedPrice.toFixed(instrument.priceScale));
    }
  }, [suggestedPrice, instrument.priceScale]);

  useEffect(() => {
    if (orderIntent) {
      setSide(orderIntent.side);
      if (orderIntent.quantity !== undefined && orderIntent.quantity > 0) {
        setQuantityInput(String(orderIntent.quantity));
      }
      setOrderType('MARKET');
      setSubmitError(null);
    }
  }, [orderIntent]);

  const position = portfolio?.positions.find((p) => p.symbol === instrument.symbol);
  const availableShares = position?.availableQuantity ?? 0;
  const availableCash = portfolio?.availableCash ?? 0;

  const parsedQty = Number(quantityInput);
  const parsedPrice = Number(limitPriceInput);

  const qtyError =
    !quantityInput.trim() || Number.isNaN(parsedQty) || parsedQty <= 0
      ? 'Enter a positive quantity.'
      : !isMultipleOf(parsedQty, instrument.lotSize)
        ? `Quantity must be a multiple of lot size (${instrument.lotSize}).`
        : undefined;

  const priceError =
    orderType === 'LIMIT'
      ? !limitPriceInput.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0
        ? 'Enter a positive limit price.'
        : !isMultipleOf(parsedPrice, instrument.tickSize)
          ? `Price must align with tick size (${instrument.tickSize}).`
          : undefined
      : undefined;

  const referenceEstimatePrice =
    orderType === 'LIMIT'
      ? Number.isFinite(parsedPrice) ? parsedPrice : 0
      : side === 'BUY'
        ? (orderBook?.bestAsk ?? instrument.lastPrice)
        : (orderBook?.bestBid ?? instrument.lastPrice);

  const estimatedNotional =
    !qtyError && referenceEstimatePrice > 0 ? parsedQty * referenceEstimatePrice : 0;

  const mutation = useMutation({
    mutationFn: () =>
      api.submitOrder({
        clientOrderId: `WEB-${instrument.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: instrument.symbol,
        side,
        type: orderType,
        quantity: parsedQty,
        limitPrice: orderType === 'LIMIT' ? parsedPrice : null,
      }),
    onSuccess: (order: Order) => {
      setPreviewOpen(false);
      setSubmitError(null);
      pushToast({
        tone: 'success',
        title: `${order.side} ${order.symbol} — ${order.status}`,
        description:
          order.filledQuantity > 0
            ? `Filled ${formatQuantity(order.filledQuantity, instrument.quantityScale)} @ ${formatPrice(order.averageFillPrice, instrument.priceScale)}`
            : `Submitted ${formatQuantity(order.quantity, instrument.quantityScale)} @ ${order.limitPrice ? formatPrice(order.limitPrice, instrument.priceScale) : 'MKT'}`,
      });
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['trades'] });
      void queryClient.invalidateQueries({ queryKey: ['orderbook', instrument.symbol] });
      void queryClient.invalidateQueries({ queryKey: ['marketTrades', instrument.symbol] });
      void queryClient.invalidateQueries({ queryKey: ['insights'] });
    },
    onError: (err: unknown) => {
      setPreviewOpen(false);
      if (err instanceof ApiClientError) {
        setSubmitError({ code: err.code, message: err.message });
        pushToast({
          tone: 'error',
          title: `Order Rejected (${err.code})`,
          description: err.message,
        });
      } else {
        setSubmitError({ code: 'NETWORK_ERROR', message: 'Failed to submit order.' });
      }
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const canReview = !qtyError && !priceError && instrument.active;

  const handleOpenPreview = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!canReview) return;
    setPreviewOpen(true);
  };

  return (
    <Card
      title="Order Entry"
      subtitle={`Simulated Paper Ticket • ${instrument.symbol}`}
    >
      <form onSubmit={handleOpenPreview} className="space-y-3.5">
        {/* Side selector */}
        <div className="grid grid-cols-2 gap-1.5 rounded-md bg-canvas p-1 border border-border">
          <button
            type="button"
            onClick={() => setSide('BUY')}
            className={clsx(
              'h-8 rounded-sm text-xs font-semibold transition-colors',
              side === 'BUY' ? 'bg-gain text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary',
            )}
          >
            Buy {instrument.symbol}
          </button>
          <button
            type="button"
            onClick={() => setSide('SELL')}
            className={clsx(
              'h-8 rounded-sm text-xs font-semibold transition-colors',
              side === 'SELL' ? 'bg-loss text-white' : 'text-ink-secondary hover:text-ink-primary',
            )}
          >
            Sell {instrument.symbol}
          </button>
        </div>

        {/* Order Type */}
        <div className="grid grid-cols-2 gap-1.5">
          {(['LIMIT', 'MARKET'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={clsx(
                'h-8 rounded-sm border text-xs font-medium transition-colors',
                orderType === t
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border bg-canvas text-ink-secondary hover:text-ink-primary',
              )}
            >
              {t === 'LIMIT' ? 'Limit Order' : 'Market Order'}
            </button>
          ))}
        </div>

        <Input
          label={`Quantity (Lot ${instrument.lotSize})`}
          type="number"
          step={instrument.lotSize}
          min={instrument.lotSize}
          mono
          value={quantityInput}
          onChange={(e) => setQuantityInput(e.target.value)}
          error={qtyError}
        />

        {/* Quick Quantity Presets */}
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick quantity presets">
          {[1, 5, 10, 25].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQuantityInput(String(preset * instrument.lotSize))}
              className="px-2 py-0.5 rounded-sm border border-border bg-canvas text-[11px] font-mono text-ink-secondary hover:text-ink-primary hover:border-border-strong transition-colors"
            >
              {preset * instrument.lotSize}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const unitPrice = referenceEstimatePrice > 0 ? referenceEstimatePrice : instrument.lastPrice;
              const rawMax =
                side === 'BUY'
                  ? unitPrice > 0
                    ? Math.floor(availableCash / unitPrice)
                    : 0
                  : availableShares;
              const lotAligned = Math.floor(rawMax / instrument.lotSize) * instrument.lotSize;
              if (lotAligned > 0) {
                setQuantityInput(String(lotAligned));
              }
            }}
            className="px-2 py-0.5 rounded-sm border border-border bg-canvas text-[11px] font-mono text-accent hover:border-accent/50 transition-colors ml-auto"
          >
            Max
          </button>
        </div>

        {orderType === 'LIMIT' ? (
          <div className="space-y-1.5">
            <Input
              label={`Limit Price (Tick ${instrument.tickSize})`}
              type="number"
              step={instrument.tickSize}
              min={instrument.tickSize}
              mono
              value={limitPriceInput}
              onChange={(e) => setLimitPriceInput(e.target.value)}
              error={priceError}
            />
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <span className="text-ink-muted">Snap to book:</span>
              <div className="flex items-center gap-1">
                {orderBook?.bestBid != null && (
                  <button
                    type="button"
                    onClick={() => setLimitPriceInput(orderBook.bestBid!.toFixed(instrument.priceScale))}
                    className="px-2 py-0.5 rounded-sm border border-border bg-canvas font-mono text-gain hover:border-gain/40 transition-colors"
                  >
                    Bid {formatPrice(orderBook.bestBid, instrument.priceScale)}
                  </button>
                )}
                {orderBook?.midpoint != null && (
                  <button
                    type="button"
                    onClick={() => {
                      const snapped =
                        Math.round(orderBook.midpoint! / instrument.tickSize) * instrument.tickSize;
                      setLimitPriceInput(snapped.toFixed(instrument.priceScale));
                    }}
                    className="px-2 py-0.5 rounded-sm border border-border bg-canvas font-mono text-ink-secondary hover:text-ink-primary hover:border-border-strong transition-colors"
                  >
                    Mid
                  </button>
                )}
                {orderBook?.bestAsk != null && (
                  <button
                    type="button"
                    onClick={() => setLimitPriceInput(orderBook.bestAsk!.toFixed(instrument.priceScale))}
                    className="px-2 py-0.5 rounded-sm border border-border bg-canvas font-mono text-loss hover:border-loss/40 transition-colors"
                  >
                    Ask {formatPrice(orderBook.bestAsk, instrument.priceScale)}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-border bg-canvas px-3 py-2 text-xs text-ink-secondary">
            Executes immediately against resting Bantler Core liquidity. Any unfilled remainder is cancelled per MVP policy.
          </div>
        )}

        {/* Account Constraint & Estimated Notional */}
        <div className="rounded-md border border-border bg-canvas px-3 py-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">
              {side === 'BUY' ? 'Available Buying Power' : `Available ${instrument.symbol}`}
            </span>
            <span className="font-mono tabular-nums text-ink-primary">
              {side === 'BUY'
                ? formatCurrency(availableCash)
                : `${formatQuantity(availableShares, instrument.quantityScale)} sh`}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">Est. Notional</span>
            <span className="font-mono tabular-nums font-medium text-ink-primary">
              {formatCurrency(estimatedNotional)}
            </span>
          </div>
        </div>

        {submitError && (
          <ErrorBanner code={submitError.code} message={submitError.message} />
        )}

        <Button
          type="submit"
          variant={side === 'BUY' ? 'buy' : 'sell'}
          className="w-full"
          disabled={!canReview}
          loading={mutation.isPending}
        >
          Review {side} {instrument.symbol}
        </Button>
      </form>

      <Modal
        open={previewOpen}
        title="Confirm Simulated Order"
        onClose={() => setPreviewOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
              Back
            </Button>
            <Button
              variant={side === 'BUY' ? 'buy' : 'sell'}
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              Submit Simulated {side}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-ink-secondary">
            Confirm your simulated paper-trading order. No real funds or exchange orders are involved.
          </p>
          <div className="rounded-md border border-border bg-canvas p-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-muted">Instrument</span>
              <span className="font-mono font-semibold text-ink-primary">{instrument.symbol}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Side / Type</span>
              <span className={side === 'BUY' ? 'font-semibold text-gain' : 'font-semibold text-loss'}>
                {side} • {orderType}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Quantity</span>
              <span className="font-mono tabular-nums text-ink-primary">
                {formatQuantity(parsedQty, instrument.quantityScale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Price</span>
              <span className="font-mono tabular-nums text-ink-primary">
                {orderType === 'LIMIT' ? formatPrice(parsedPrice, instrument.priceScale) : 'Market Liquidity'}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-2">
              <span className="text-ink-muted">Estimated Notional</span>
              <span className="font-mono tabular-nums font-semibold text-ink-primary">
                {formatCurrency(estimatedNotional)}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
