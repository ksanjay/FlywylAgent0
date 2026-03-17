/**
 * HMM Regime — "What Next?"
 * LOW WEIGHT (x1)
 * Classifies current volatility regime: Low / Mid / High
 * TODO: port full HMM logic from ksanjay/Hidden_Markov_Model_For_Stocks
 */

import type { StockData, ToolResult } from "../../shared/types.js";

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);
  if (closes.length < 30) return stub("Insufficient data");

  // 20-day rolling volatility (annualised)
  const returns = closes.slice(0, 21).map((c, i) =>
    i === 0 ? 0 : Math.log(closes[i - 1] / c)
  ).slice(1);

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / returns.length;
  const vol = Math.sqrt(variance * 252) * 100; // annualised %

  let regime: string;
  let signal: "BUY" | "SELL" | "HOLD";

  if (vol < 15) {
    regime = "Low Volatility";
    signal = "BUY";
  } else if (vol < 30) {
    regime = "Mid Volatility";
    signal = "HOLD";
  } else {
    regime = "High Volatility";
    signal = "SELL";
  }

  return {
    tool: "hmmRegime",
    label: "What Next? (HMM Regime)",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail: `${regime} | Annualised vol ${vol.toFixed(1)}%`,
    raw: { regime, annualisedVol: vol },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "hmmRegime", label: "What Next? (HMM Regime)", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
