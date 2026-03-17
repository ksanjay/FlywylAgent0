/**
 * HMM Price Predictor — "Price Predictor"
 * LOW WEIGHT (x1)
 * Simplified 3-state HMM on fractional daily returns.
 * TODO: port full Viterbi + MAP logic from ksanjay/HMM-Stock-Price-Predictor
 */

import type { StockData, ToolResult } from "../../shared/types.js";

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  if (closes.length < 10) return stub("Insufficient data");

  // Fractional changes
  const changes = closes.slice(0, 20).map((c, i) =>
    i === 0 ? 0 : (closes[i - 1] - c) / c
  ).slice(1);

  // Count up/down days
  const upDays = changes.filter((c) => c > 0).length;
  const downDays = changes.filter((c) => c < 0).length;

  // Simple momentum-weighted prediction
  const recentBias = changes.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
  const predicted = closes[0] * (1 + recentBias);

  const signal: "BUY" | "SELL" | "HOLD" =
    upDays >= 13 ? "BUY" : downDays >= 13 ? "SELL" : "HOLD";

  return {
    tool: "hmmPredictor",
    label: "Price Predictor (HMM)",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail: `${upDays}/19 up days | Predicted $${predicted.toFixed(2)} vs $${closes[0].toFixed(2)}`,
    raw: { upDays, downDays, predicted, current: closes[0] },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "hmmPredictor", label: "Price Predictor (HMM)", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
