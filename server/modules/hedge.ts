/**
 * Signal — "Time to Hedge?"
 * LOW WEIGHT (x1)
 * 3-of-5 indicator consensus: RSI, MACD, Bollinger Bands, Volume, Price Trend
 * TODO: port full logic from ksanjay/Signal
 */

import type { StockData, ToolResult } from "../../shared/types.js";

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = [];
  let prev = values[values.length - 1];
  for (let i = values.length - 1; i >= 0; i--) {
    prev = values[i] * k + prev * (1 - k);
    result.unshift(prev);
  }
  return result;
}

function rsi(closes: number[], period = 14): number {
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i - 1] - closes[i];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const rs = losses === 0 ? 100 : gains / losses;
  return 100 - 100 / (1 + rs);
}

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  const volumes = data.daily.map((c) => c.volume);

  if (closes.length < 30) return stub("Insufficient data");

  const rsiVal = rsi(closes);
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const macd = (ema12[0] ?? 0) - (ema26[0] ?? 0);

  const sma20 = closes.slice(0, 20).reduce((a, b) => a + b, 0) / 20;
  const stdDev = Math.sqrt(
    closes.slice(0, 20).reduce((sum, c) => sum + (c - sma20) ** 2, 0) / 20
  );
  const bbUpper = sma20 + 2 * stdDev;
  const bbLower = sma20 - 2 * stdDev;
  const price = closes[0];

  const avgVol = volumes.slice(1, 21).reduce((a, b) => a + b, 0) / 20;
  const volRatio = volumes[0] / avgVol;

  // Count bullish signals
  const bullish = [
    rsiVal > 50,
    macd > 0,
    price > sma20,
    price < bbUpper,
    volRatio > 1,
  ].filter(Boolean).length;

  let signal: "BUY" | "SELL" | "HOLD";
  if (bullish >= 4) signal = "BUY";
  else if (bullish <= 1) signal = "SELL";
  else signal = "HOLD";

  return {
    tool: "hedge",
    label: "Time to Hedge? (Signal)",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail: `${bullish}/5 bullish signals | RSI ${rsiVal.toFixed(0)} | MACD ${macd.toFixed(2)}`,
    raw: { rsi: rsiVal, macd, bbUpper, bbLower, sma20, volRatio },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "hedge", label: "Time to Hedge? (Signal)", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
