import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Camera, Crosshair, Maximize2 } from 'lucide-react';
import type { Candle, SimulatorRunStatus } from '@/types/api';
import { formatCompactNumber, formatPrice } from '@/lib/format';
import { computeBollingerBands, computeEMA, computeSMA } from '@/lib/indicators';
import { getChartPalette, useTheme } from '@/lib/theme';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/FeedbackStates';
import { clsx } from 'clsx';

export type ChartStyleType = 'candles' | 'hollow' | 'area';

export interface IndicatorToggles {
  sma20: boolean;
  ema9: boolean;
  bollinger: boolean;
}

export interface SuperchartHandle {
  fitContent: () => void;
  downloadSnapshot: () => void;
}

const TIMEFRAMES = ['1m', '5m', '1h', '1d'] as const;

export const CandlestickChart = forwardRef<
  SuperchartHandle,
  {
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
    chartStyle?: ChartStyleType;
    onChartStyleChange?: (style: ChartStyleType) => void;
    indicators?: IndicatorToggles;
    onIndicatorsChange?: (next: IndicatorToggles) => void;
    magnetMode?: boolean;
    onMagnetModeChange?: (magnet: boolean) => void;
  }
>(function CandlestickChart(
  {
    symbol,
    candles,
    priceScale,
    timeframe,
    onTimeframeChange,
    simulatorStatus,
    loading,
    error,
    onRetry,
    height = 360,
    chartStyle: controlledStyle,
    onChartStyleChange,
    indicators: controlledIndicators,
    onIndicatorsChange,
    magnetMode: controlledMagnet,
    onMagnetModeChange,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<'Area'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const emaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);

  const [localStyle, setLocalStyle] = useState<ChartStyleType>('candles');
  const [localIndicators, setLocalIndicators] = useState<IndicatorToggles>({
    sma20: true,
    ema9: false,
    bollinger: false,
  });
  const [localMagnet, setLocalMagnet] = useState(false);

  const chartStyle = controlledStyle ?? localStyle;
  const setChartStyle = onChartStyleChange ?? setLocalStyle;
  const indicators = controlledIndicators ?? localIndicators;
  const setIndicators = onIndicatorsChange ?? setLocalIndicators;
  const magnetMode = controlledMagnet ?? localMagnet;
  const setMagnetMode = onMagnetModeChange ?? setLocalMagnet;

  const [hovered, setHovered] = useState<Candle | null>(null);
  const [chartReady, setChartReady] = useState(false);
  const { resolvedTheme } = useTheme();
  const palette = getChartPalette(resolvedTheme);

  const fitContent = () => {
    chartRef.current?.timeScale().fitContent();
  };

  const downloadSnapshot = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const canvas = chart.takeScreenshot();
    const link = document.createElement('a');
    link.download = `bantler-${symbol}-${timeframe}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  useImperativeHandle(ref, () => ({
    fitContent,
    downloadSnapshot,
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialWidth = el.clientWidth > 0 ? el.clientWidth : 640;
    const initPalette = getChartPalette(resolvedTheme);
    const chart = createChart(el, {
      width: initialWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: initPalette.background },
        textColor: initPalette.textColor,
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: initPalette.grid },
        horzLines: { color: initPalette.grid },
      },
      crosshair: {
        mode: magnetMode ? CrosshairMode.Magnet : CrosshairMode.Normal,
        vertLine: { color: initPalette.crosshair, labelBackgroundColor: initPalette.labelBg },
        horzLine: { color: initPalette.crosshair, labelBackgroundColor: initPalette.labelBg },
      },
      rightPriceScale: {
        borderColor: initPalette.border,
      },
      timeScale: {
        borderColor: initPalette.border,
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        rightOffset: 3,
      },
    });

    const priceFormat = {
      type: 'price' as const,
      precision: priceScale,
      minMove: 1 / Math.pow(10, priceScale),
    };

    const candleSeries = chart.addCandlestickSeries({
      upColor: chartStyle === 'hollow' ? 'transparent' : initPalette.up,
      downColor: initPalette.down,
      borderUpColor: initPalette.up,
      borderDownColor: initPalette.down,
      wickUpColor: initPalette.up,
      wickDownColor: initPalette.down,
      visible: chartStyle !== 'area',
      priceFormat,
    });

    const areaSeries = chart.addAreaSeries({
      lineColor: initPalette.accent,
      topColor: initPalette.areaTop,
      bottomColor: initPalette.areaBottom,
      lineWidth: 2,
      visible: chartStyle === 'area',
      priceFormat,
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

    const smaSeries = chart.addLineSeries({
      color: '#F59E0B',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      priceFormat,
    });

    const emaSeries = chart.addLineSeries({
      color: '#38BDF8',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      priceFormat,
    });

    const bbUpper = chart.addLineSeries({
      color: 'rgba(129, 140, 248, 0.75)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      priceFormat,
    });

    const bbLower = chart.addLineSeries({
      color: 'rgba(129, 140, 248, 0.75)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      priceFormat,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    areaSeriesRef.current = areaSeries;
    volumeSeriesRef.current = volumeSeries;
    smaSeriesRef.current = smaSeries;
    emaSeriesRef.current = emaSeries;
    bbUpperRef.current = bbUpper;
    bbLowerRef.current = bbLower;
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
      areaSeriesRef.current = null;
      volumeSeriesRef.current = null;
      smaSeriesRef.current = null;
      emaSeriesRef.current = null;
      bbUpperRef.current = null;
      bbLowerRef.current = null;
    };
  }, [height, priceScale]);

  // Apply theme, crosshair magnet & series visibility without destroying chart instance
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const areaSeries = areaSeriesRef.current;
    const smaSeries = smaSeriesRef.current;
    const emaSeries = emaSeriesRef.current;
    const bbUpper = bbUpperRef.current;
    const bbLower = bbLowerRef.current;
    if (!chart || !candleSeries || !areaSeries) return;

    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: palette.background },
        textColor: palette.textColor,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      rightPriceScale: { borderColor: palette.border },
      timeScale: { borderColor: palette.border },
      crosshair: {
        mode: magnetMode ? CrosshairMode.Magnet : CrosshairMode.Normal,
        vertLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
        horzLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
      },
    });
    candleSeries.applyOptions({
      visible: chartStyle !== 'area',
      upColor: chartStyle === 'hollow' ? 'transparent' : palette.up,
      downColor: palette.down,
      borderUpColor: palette.up,
      borderDownColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });
    areaSeries.applyOptions({
      visible: chartStyle === 'area',
      lineColor: palette.accent,
      topColor: palette.areaTop,
      bottomColor: palette.areaBottom,
    });
    smaSeries?.applyOptions({ color: palette.sma });
    emaSeries?.applyOptions({ color: palette.ema });
    bbUpper?.applyOptions({ color: palette.bb });
    bbLower?.applyOptions({ color: palette.bb });
  }, [chartStyle, magnetMode, chartReady, resolvedTheme]);

  // Sync OHLCV + indicators
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const areaSeries = areaSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const smaSeries = smaSeriesRef.current;
    const emaSeries = emaSeriesRef.current;
    const bbUpper = bbUpperRef.current;
    const bbLower = bbLowerRef.current;
    const chart = chartRef.current;

    if (
      !chartReady ||
      !candleSeries ||
      !areaSeries ||
      !volumeSeries ||
      !smaSeries ||
      !emaSeries ||
      !bbUpper ||
      !bbLower ||
      !chart
    ) {
      return;
    }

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
    areaSeries.setData(
      sorted.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.close,
      })),
    );
    volumeSeries.setData(
      sorted.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? palette.volumeUp : palette.volumeDown,
      })),
    );

    smaSeries.setData(
      indicators.sma20
        ? computeSMA(sorted, 20).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        : [],
    );
    emaSeries.setData(
      indicators.ema9
        ? computeEMA(sorted, 9).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        : [],
    );
    if (indicators.bollinger) {
      const bands = computeBollingerBands(sorted, 20, 2);
      bbUpper.setData(bands.map((b) => ({ time: b.time as UTCTimestamp, value: b.upper })));
      bbLower.setData(bands.map((b) => ({ time: b.time as UTCTimestamp, value: b.lower })));
    } else {
      bbUpper.setData([]);
      bbLower.setData([]);
    }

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
  }, [candles, indicators, chartReady]);

  const activeCandle = hovered ?? (candles.length > 0 ? candles[candles.length - 1] : null);
  const showOverlay = Boolean(error) || candles.length === 0;

  return (
    <div className="rounded-md border border-border bg-surface overflow-hidden">
      {/* TradingView-style Superchart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5 bg-surface">
        {/* Left: Timeframes & Chart Style */}
        <div className="flex flex-wrap items-center gap-2">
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

          <div className="inline-flex rounded-sm border border-border bg-canvas p-0.5" role="group" aria-label="Chart style">
            {(
              [
                { id: 'candles', label: 'Candles' },
                { id: 'hollow', label: 'Hollow' },
                { id: 'area', label: 'Area' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setChartStyle(st.id)}
                className={clsx(
                  'px-2 py-0.5 text-[11px] rounded-sm transition-colors',
                  chartStyle === st.id
                    ? 'bg-surface-elevated text-ink-primary font-medium'
                    : 'text-ink-muted hover:text-ink-primary',
                )}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Technical Overlays */}
          <div className="hidden sm:inline-flex items-center gap-1 border-l border-border pl-2">
            <button
              type="button"
              onClick={() => setIndicators({ ...indicators, sma20: !indicators.sma20 })}
              className={clsx(
                'px-2 py-0.5 rounded-sm text-[11px] font-mono border transition-colors',
                indicators.sma20
                  ? 'border-warn/50 bg-warn-soft text-warn'
                  : 'border-border bg-canvas text-ink-muted hover:text-ink-primary',
              )}
            >
              SMA 20
            </button>
            <button
              type="button"
              onClick={() => setIndicators({ ...indicators, ema9: !indicators.ema9 })}
              className={clsx(
                'px-2 py-0.5 rounded-sm text-[11px] font-mono border transition-colors',
                indicators.ema9
                  ? 'border-sky-500/40 bg-sky-500/12 text-sky-600 dark:text-sky-300'
                  : 'border-border bg-canvas text-ink-muted hover:text-ink-primary',
              )}
            >
              EMA 9
            </button>
            <button
              type="button"
              onClick={() => setIndicators({ ...indicators, bollinger: !indicators.bollinger })}
              className={clsx(
                'px-2 py-0.5 rounded-sm text-[11px] font-mono border transition-colors',
                indicators.bollinger
                  ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-600 dark:text-indigo-300'
                  : 'border-border bg-canvas text-ink-muted hover:text-ink-primary',
              )}
            >
              BB 20
            </button>
          </div>
        </div>

        {/* Right: Utility Buttons */}
        <div className="flex items-center gap-1.5">
          {simulatorStatus && simulatorStatus !== 'RUNNING' && (
            <span className="text-[11px] font-medium text-warn border border-warn/30 bg-warn-soft rounded-sm px-2 py-0.5">
              Sim {simulatorStatus}
            </span>
          )}
          <button
            type="button"
            title="Toggle crosshair magnet"
            aria-label="Toggle crosshair magnet"
            onClick={() => setMagnetMode(!magnetMode)}
            className={clsx(
              'p-1.5 rounded-sm border transition-colors',
              magnetMode
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-canvas text-ink-muted hover:text-ink-primary',
            )}
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Fit chart to view"
            aria-label="Fit chart to view"
            onClick={fitContent}
            className="p-1.5 rounded-sm border border-border bg-canvas text-ink-muted hover:text-ink-primary transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Save chart PNG snapshot"
            aria-label="Save chart PNG snapshot"
            onClick={downloadSnapshot}
            className="p-1.5 rounded-sm border border-border bg-canvas text-ink-muted hover:text-ink-primary transition-colors"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live OHLCV + Active Indicator Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 bg-canvas border-b border-border/60 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-ink-primary">{symbol} Synthetic Price</span>
          {activeCandle && (
            <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-ink-secondary">
              <span>O <strong className={activeCandle.close >= activeCandle.open ? 'text-gain' : 'text-loss'}>{formatPrice(activeCandle.open, priceScale)}</strong></span>
              <span>H <strong className={activeCandle.close >= activeCandle.open ? 'text-gain' : 'text-loss'}>{formatPrice(activeCandle.high, priceScale)}</strong></span>
              <span>L <strong className={activeCandle.close >= activeCandle.open ? 'text-gain' : 'text-loss'}>{formatPrice(activeCandle.low, priceScale)}</strong></span>
              <span>C <strong className={activeCandle.close >= activeCandle.open ? 'text-gain' : 'text-loss'}>{formatPrice(activeCandle.close, priceScale)}</strong></span>
              <span>Vol <strong className="text-ink-primary">{formatCompactNumber(activeCandle.volume)}</strong></span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-ink-muted">
          {indicators.sma20 && <span className="text-warn">SMA(20)</span>}
          {indicators.ema9 && <span className="text-sky-600 dark:text-sky-300">EMA(9)</span>}
          {indicators.bollinger && <span className="text-indigo-600 dark:text-indigo-300">BB(20,2)</span>}
        </div>
      </div>

      {/* Canvas Mount */}
      <div className="relative bg-canvas">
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
});
