import { useEffect, useRef } from 'react';
import { ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { PortfolioSnapshot } from '@/types/api';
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

  useEffect(() => {
    const el = containerRef.current;
    if (!el || snapshots.length === 0) return;

    const initialWidth = el.clientWidth > 0 ? el.clientWidth : 520;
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
      rightPriceScale: { borderColor: '#1E293B' },
      timeScale: { borderColor: '#1E293B', timeVisible: true },
    });

    const series = chart.addAreaSeries({
      lineColor: '#14B8A6',
      topColor: 'rgba(20, 184, 166, 0.28)',
      bottomColor: 'rgba(20, 184, 166, 0.02)',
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
  }, [snapshots, height]);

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
