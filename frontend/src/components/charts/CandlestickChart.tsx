import { useEffect, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle, SimulatorRunStatus } from '@/types/api';
import { formatCompactNumber, formatPrice } from '@/lib/format';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { clsx } from 'clsx';

const TIMEFRAMES = ['1m', '5m', '1h', '1d'] as const;

export function CandlestickChart({
  symbol,
  candles,
  priceScale,
  timeframe,
  onTimeframeChange,
  simulatorStatus,
  loading,
  error,
  onRetry,
  height = 308,
}: {
  symbol: string;
  candles: Candle[];
  priceScale: number;
  timeframe: string;
  onTimeframeChange: (tf: string) => void;
  simulatorStatus?: SimulatorRunStatus;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const [hovered, setHovered] = useState<Candle | null>(null);
  const [chartReady, setChartReady] = useState(false);

  // Keep chart container mounted unconditionally so ref is always available on first render.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialWidth = el.clientWidth > 0 ? el.clientWidth : 600;
    const chart = createChart(el, {
      width: initialWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0B0F14' },
        textColor: '#94A3B8',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.08)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.08)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#475569', labelBackgroundColor: '#171F2E' },
        horzLine: { color: '#475569', labelBackgroundColor: '#171F2E' },
      },
      rightPriceScale: {
        borderColor: '#1E293B',
      },
      timeScale: {
        borderColor: '#1E293B',
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        rightOffset: 2,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#10B981',
      downColor: '#EF4444',
      borderUpColor: '#10B981',
      borderDownColor: '#EF4444',
      wickUpColor: '#10B981',
      wickDownColor: '#EF4444',
      priceFormat: {
        type: 'price',
        precision: priceScale,
        minMove: 1 / Math.pow(10, priceScale),
      },
    });

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    setChartReady(true);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      setChartReady(false);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [height, priceScale]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const chart = chartRef.current;
    if (!chartReady || !candleSeries || !volumeSeries || !chart) return;

    // Deduplicate timestamps in ascending order
    const byTime = new Map<number, Candle>();
    for (const c of candles) {
      byTime.set(c.time, c);
    }
    const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);

    candleSeries.setData(
      sorted.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    volumeSeries.setData(
      sorted.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)',
      })),
    );
    if (sorted.length > 0) {
      chart.timeScale().fitContent();
    }

    const handler = (param: { time?: unknown }) => {
      if (typeof param.time === 'number') {
        setHovered(byTime.get(param.time) ?? null);
      } else {
        setHovered(null);
      }
    };
    chart.subscribeCrosshairMove(handler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
    };
  }, [candles, chartReady]);

  const activeCandle = hovered ?? (candles.length > 0 ? candles[candles.length - 1] : null);
  const showOverlay = Boolean(error) || candles.length === 0;

  return (
    <div className="rounded-md border border-border bg-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 bg-surface">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-ink-primary">{symbol} Synthetic Price</span>
          {activeCandle && (
            <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-[11px] text-ink-secondary">
              <span>O <strong className="text-ink-primary">{formatPrice(activeCandle.open, priceScale)}</strong></span>
              <span>H <strong className="text-ink-primary">{formatPrice(activeCandle.high, priceScale)}</strong></span>
              <span>L <strong className="text-ink-primary">{formatPrice(activeCandle.low, priceScale)}</strong></span>
              <span>C <strong className="text-ink-primary">{formatPrice(activeCandle.close, priceScale)}</strong></span>
              <span>V <strong className="text-ink-primary">{formatCompactNumber(activeCandle.volume)}</strong></span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {simulatorStatus && simulatorStatus !== 'RUNNING' && (
            <span className="text-[11px] font-medium text-warn border border-warn/30 bg-warn-soft rounded-sm px-2 py-0.5">
              Sim {simulatorStatus}
            </span>
          )}
          <div className="inline-flex rounded-sm border border-border bg-canvas p-0.5" role="group" aria-label="Timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={clsx(
                  'px-2 py-0.5 text-[11px] font-mono rounded-sm transition-colors',
                  timeframe === tf
                    ? 'bg-surface-elevated text-accent font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative p-2 bg-canvas">
        <div
          ref={containerRef}
          style={{ height }}
          className={clsx('w-full', showOverlay && 'opacity-0 pointer-events-none')}
          aria-label={`${symbol} candlestick chart`}
        />
        {showOverlay && (
          <div className="absolute inset-2 flex items-center justify-center">
            {error ? (
              <div className="w-full max-w-md p-4">
                <ErrorBanner message={error} onRetry={onRetry} />
              </div>
            ) : loading ? (
              <Skeleton className="w-full h-full" />
            ) : (
              <EmptyState
                title="No synthetic candles available"
                description="Market candles will appear once the deterministic simulator has seeded or stepped this timeframe."
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
