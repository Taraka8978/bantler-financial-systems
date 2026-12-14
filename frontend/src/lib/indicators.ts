import type { Candle } from '@/types/api';

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

function sortAscendingUnique(candles: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const c of candles) byTime.set(c.time, c);
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

/**
 * Simple Moving Average over close prices.
 */
export function computeSMA(candles: Candle[], period = 20): IndicatorPoint[] {
  const sorted = sortAscendingUnique(candles);
  if (sorted.length < period || period <= 0) return [];
  const result: IndicatorPoint[] = [];
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i].close;
    if (i >= period) {
      sum -= sorted[i - period].close;
    }
    if (i >= period - 1) {
      result.push({ time: sorted[i].time, value: sum / period });
    }
  }
  return result;
}

/**
 * Exponential Moving Average over close prices.
 */
export function computeEMA(candles: Candle[], period = 9): IndicatorPoint[] {
  const sorted = sortAscendingUnique(candles);
  if (sorted.length < period || period <= 0) return [];
  const k = 2 / (period + 1);
  let ema = sorted.slice(0, period).reduce((acc, c) => acc + c.close, 0) / period;
  const result: IndicatorPoint[] = [{ time: sorted[period - 1].time, value: ema }];
  for (let i = period; i < sorted.length; i++) {
    ema = sorted[i].close * k + ema * (1 - k);
    result.push({ time: sorted[i].time, value: ema });
  }
  return result;
}

/**
 * Bollinger Bands (SMA +/- stdDev * multiplier).
 */
export function computeBollingerBands(
  candles: Candle[],
  period = 20,
  multiplier = 2,
): BollingerPoint[] {
  const sorted = sortAscendingUnique(candles);
  if (sorted.length < period || period <= 1) return [];
  const result: BollingerPoint[] = [];
  for (let i = period - 1; i < sorted.length; i++) {
    const window = sorted.slice(i - period + 1, i + 1);
    const mean = window.reduce((acc, c) => acc + c.close, 0) / period;
    const variance =
      window.reduce((acc, c) => acc + Math.pow(c.close - mean, 2), 0) / period;
    const stdDev = Math.sqrt(variance);
    result.push({
      time: sorted[i].time,
      upper: mean + multiplier * stdDev,
      middle: mean,
      lower: mean - multiplier * stdDev,
    });
  }
  return result;
}
