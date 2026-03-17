/**
 * Momentum Screener — "Momentum Screener"
 * LOW WEIGHT (x1)
 * 12-1 month momentum with Information Discreteness (ID) score.
 * TODO: port full ID logic from ksanjay/Momentum_Screener
 */

import type { StockData, ToolResult } from "../../shared/types.js";

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  if (closes.length < 252) return stub("Need 1yr of data for momentum calculation");

  // 12-month return, skip last month (classic Jegadeesh-Titman)
  const momentum12_1 = (closes[21] - closes[252]) / closes[252];

  // 1-month return
  const momentum1 = (closes[0] - closes[21]) / closes[21];

  // Information Discreteness proxy: fraction of up-days in momentum window
  const window = closes.slice(0, 252);
  const upDays = window.filter((_, i) => i > 0 && window[i - 1] > window[i]).length;
  const idScore = (upDays / (window.length - 1) - 0.5) * 2; // normalised -1 to +1

  let signal: "BUY" | "SELL" | "HOLD";
  if (momentum12_1 > 0.15) signal = "BUY";
  else if (momentum12_1 < -0.10) signal = "SELL";
  else signal = "HOLD";

  return {
    tool: "momentum",
    label: "Momentum Screener",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail: `12-1mo momentum ${(momentum12_1 * 100).toFixed(1)}% | 1mo ${(momentum1 * 100).toFixed(1)}% | ID ${idScore.toFixed(2)}`,
    raw: { momentum12_1, momentum1, idScore },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "momentum", label: "Momentum Screener", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
