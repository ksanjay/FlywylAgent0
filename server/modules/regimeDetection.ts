/**
 * Regime Detection — "Regime Detection"
 * LOW WEIGHT (x1)
 * Wasserstein K-Means on log returns.
 * Original uses CSV input; ported here to accept price arrays directly.
 * TODO: port full Wasserstein logic from ksanjay/Regime_Detection
 */

import type { StockData, ToolResult } from "../../shared/types.js";

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  if (closes.length < 60) return stub("Insufficient data");

  const logReturns = closes.slice(0, 60).map((c, i) =>
    i === 0 ? 0 : Math.log(closes[i - 1] / c)
  ).slice(1);

  // Simple regime proxy until Wasserstein is ported: rolling vol clustering
  const recentVol = Math.sqrt(
    logReturns.slice(0, 10).reduce((s, r) => s + r ** 2, 0) / 10
  ) * Math.sqrt(252);

  const historicalVol = Math.sqrt(
    logReturns.reduce((s, r) => s + r ** 2, 0) / logReturns.length
  ) * Math.sqrt(252);

  const volRatio = recentVol / historicalVol;

  let regime: string;
  let signal: "BUY" | "SELL" | "HOLD";

  if (volRatio < 0.8) {
    regime = "Calm / Trending";
    signal = "BUY";
  } else if (volRatio > 1.3) {
    regime = "Elevated Risk";
    signal = "SELL";
  } else {
    regime = "Normal";
    signal = "HOLD";
  }

  return {
    tool: "regimeDetection",
    label: "Regime Detection",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail: `${regime} | Vol ratio ${volRatio.toFixed(2)}x historical`,
    raw: { regime, recentVol, historicalVol, volRatio },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "regimeDetection", label: "Regime Detection", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
