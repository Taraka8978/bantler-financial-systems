import { useEffect, useRef } from 'react';
import { ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { PortfolioSnapshot } from '@/types/api';
import { getChartPalette, useTheme } from '@/lib/theme';
import { EmptyState } from '@/components/ui/FeedbackStates';
import { clsx } from 'clsx';

export function EquityCurveChart({
  snapshots,
  height = 240,
}: {
  snapshots: PortfolioSnapshot[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const el = containerRef.current;
    if (!el || snapshots.length === 0) return;

    const palette = getChartPalette(resolvedTheme);
    const initialWidth = el.clientWidth > 0 ? el.clientWidth : 520;
    const chart = createChart(el, {
      width: initialWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: palette.background },
        textColor: palette.textColor,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      rightPriceScale: { borderColor: palette.border },
      timeScale: { borderColor: palette.border, timeVisible: true },
    });

    const series = chart.addAreaSeries({
      lineColor: palette.accent,
      topColor: palette.areaTop,
      bottomColor: palette.areaBottom,
      lineWidth: 2,
    });

    const dedup = new Map<number, number>();
    for (const s of snapshots) {
      const t = Math.floor(new Date(s.capturedAt).getTime() / 1000);
      dedup.set(t, s.totalEquity);
    }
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
  }, [snapshots, height, resolvedTheme]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        style={{ height }}
        className={clsx('w-full', snapshots.length === 0 && 'hidden')}
        aria-label="Portfolio equity curve"
      />
      {snapshots.length === 0 && (
        <EmptyState
          title="No equity snapshots yet"
          description="Portfolio equity snapshots are recorded automatically as your simulated trades settle."
        />
      )}
    </div>
  );
}
