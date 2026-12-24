import { useEffect, useRef } from 'react';
import { ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { Candle } from '@/types/api';
import { getChartPalette, useTheme } from '@/lib/theme';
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
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const palette = getChartPalette(resolvedTheme);
    const lineColor = positive ? palette.up : palette.down;
    const topColor = positive ? palette.volumeUp : palette.volumeDown;
    const bottomColor = positive ? 'rgba(0, 156, 100, 0.01)' : 'rgba(225, 29, 72, 0.01)';

    const chart = createChart(el, {
      width: el.clientWidth > 0 ? el.clientWidth : 440,
      height,
      layout: {
        background: { type: ColorType.Solid, color: palette.background },
        textColor: palette.textColor,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: palette.grid },
      },
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: { top: 0.12, bottom: 0.1 },
      },
      timeScale: {
        borderColor: palette.border,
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
  }, [candles, positive, priceScale, height, resolvedTheme]);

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
