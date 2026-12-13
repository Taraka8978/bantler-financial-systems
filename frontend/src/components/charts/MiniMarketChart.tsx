import { useEffect, useRef } from 'react';
import { ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { Candle } from '@/types/api';
import { Skeleton } from '@/components/ui/FeedbackStates';
import { clsx } from 'clsx';

export function MiniMarketChart({
  candles,
  positive,
  priceScale = 2,
  loading,
  height = 175,
}: {
  candles: Candle[];
  positive: boolean;
  priceScale?: number;
  loading?: boolean;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const lineColor = positive ? '#10B981' : '#EF4444';
    const topColor = positive ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.26)';
    const bottomColor = positive ? 'rgba(16, 185, 129, 0.01)' : 'rgba(239, 68, 68, 0.01)';

    const chart = createChart(el, {
      width: el.clientWidth > 0 ? el.clientWidth : 440,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0B0F14' },
        textColor: '#7C8DA6',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: 'rgba(148, 163, 184, 0.07)' },
      },
      rightPriceScale: {
        borderColor: '#1E293B',
        scaleMargins: { top: 0.12, bottom: 0.1 },
      },
      timeScale: {
        borderColor: '#1E293B',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: false,
      handleScale: false,
    });

    const series = chart.addAreaSeries({
      lineColor,
      topColor,
      bottomColor,
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: priceScale,
        minMove: 1 / Math.pow(10, priceScale),
      },
    });

    const dedup = new Map<number, number>();
    for (const c of candles) dedup.set(c.time, c.close);
    const points = Array.from(dedup.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, value]) => ({ time: time as UTCTimestamp, value }));

    series.setData(points);
    chart.timeScale().fitContent();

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
      chart.remove();
    };
  }, [candles, positive, priceScale, height]);

  return (
    <div className="relative w-full overflow-hidden rounded-sm border border-border bg-canvas">
      <div
        ref={containerRef}
        style={{ height }}
        className={clsx('w-full', candles.length === 0 && 'opacity-0')}
        aria-label="Live synthetic price preview chart"
      />
      {loading && candles.length === 0 && (
        <Skeleton className="absolute inset-0 w-full h-full" />
      )}
    </div>
  );
}
