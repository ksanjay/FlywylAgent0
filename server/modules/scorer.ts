/**
 * Weighted signal scorer.
 *
 * Weights:
 *   high (x3): Druckenmiller, Stage Analyzer, Volume Profiler
 *   low  (x1): all other tools
 *
 * Score range: -12 to +12
 *   > +4  → BUY
 *   < -4  → SELL
 *   else  → HOLD
 */

import type {
  ToolResult,
  TickerAnalysis,
  SignalValue,
} from "../../shared/types.js";

const WEIGHT: Record<"high" | "low", number> = { high: 3, low: 1 };

const BUY_THRESHOLD = 4;
const SELL_THRESHOLD = -4;

export function buildRecommendation(
  ticker: string,
  results: ToolResult[]
): TickerAnalysis {
  const known = results.filter((r) => r.signal !== "UNKNOWN");

  const weightedScore = known.reduce((sum, r) => {
    return sum + r.score * WEIGHT[r.weight];
  }, 0);

  const maxPossible = known.reduce(
    (sum, r) => sum + WEIGHT[r.weight],
    0
  );

  // Confidence: how far the score is from zero, normalised 0–100
  const confidence =
    maxPossible > 0
      ? Math.round((Math.abs(weightedScore) / maxPossible) * 100)
      : 0;

  let recommendation: SignalValue;
  if (weightedScore > BUY_THRESHOLD) recommendation = "BUY";
  else if (weightedScore < SELL_THRESHOLD) recommendation = "SELL";
  else recommendation = "HOLD";

  const bullish = known.filter((r) => r.score > 0).length;
  const bearish = known.filter((r) => r.score < 0).length;
  const neutral = known.filter((r) => r.score === 0).length;

  const summary = `${bullish} bullish / ${neutral} neutral / ${bearish} bearish across ${known.length} tools`;

  return {
    ticker,
    results,
    recommendation,
    confidence,
    weightedScore,
    summary,
    analyzedAt: new Date().toISOString(),
  };
}
