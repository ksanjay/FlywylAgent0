/**
 * Bottom Fishing — "Bottom Fishing"
 * LOW WEIGHT (x1)
 * EMA crossover, basing pattern, distance from 52-week low.
 * TODO: port full logic from ksanjay/Bottom_Fishing
 */

import type { StockData, ToolResult } from "../../shared/types.js";

function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);
  let val = values[values.length - 1];
  for (let i = values.length - 2; i >= 0; i--) {
    val = values[i] * k + val * (1 - k);
  }
  return val;
}

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  if (closes.length < 30) return stub("Insufficient data");

  const price = closes[0];
  const low52w = Math.min(...closes.slice(0, 252));
  const distFromLow = ((price - low52w) / low52w) * 100;

  const ema5 = ema(closes.slice(0, 20), 5);
  const ema20 = ema(closes.slice(0, 40), 20);
  const emaCross = ema5 > ema20;

  // Basing: low standard deviation over last 10 days
  const recent = closes.slice(0, 10);
  const mean = recent.reduce((a, b) => a + b, 0) / 10;
  const stdDev = Math.sqrt(recent.reduce((s, c) => s + (c - mean) ** 2, 0) / 10);
  const isBasing = stdDev / mean < 0.02;

  let signal: "BUY" | "SELL" | "HOLD";
  let detail: string;

  if (distFromLow < 15 && emaCross && isBasing) {
    signal = "BUY";
    detail = `Strong Buy Setup: ${distFromLow.toFixed(1)}% above 52wk low | EMA cross | Basing`;
  } else if (distFromLow < 20 && (emaCross || isBasing)) {
    signal = "BUY";
    detail = `Watch: ${distFromLow.toFixed(1)}% above 52wk low`;
  } else if (!emaCross && distFromLow > 50) {
    signal = "SELL";
    detail = `Waterfall: ${distFromLow.toFixed(1)}% above 52wk low, no EMA cross`;
  } else {
    signal = "HOLD";
    detail = `${distFromLow.toFixed(1)}% above 52wk low | ${emaCross ? "EMA bullish" : "EMA bearish"}`;
  }

  return {
    tool: "bottomFishing",
    label: "Bottom Fishing",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail,
    raw: { distFromLow, ema5, ema20, emaCross, isBasing, low52w },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "bottomFishing", label: "Bottom Fishing", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
