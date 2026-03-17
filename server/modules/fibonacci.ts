/**
 * Fibonacci Mean Reversion — "Fibonacci Mean Reversion"
 * LOW WEIGHT (x1)
 * Fibonacci retracement levels; signal based on price position relative to key levels.
 * TODO: port full logic from ksanjay/Fibonacci_Mean_Reversion
 */

import type { StockData, ToolResult } from "../../shared/types.js";

const FIB_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786];

export async function analyze(data: StockData): Promise<ToolResult> {
  const candles = data.daily.slice(0, 90); // 3-month window
  if (candles.length < 20) return stub("Insufficient data");

  const high = Math.max(...candles.map((c) => c.high));
  const low = Math.min(...candles.map((c) => c.low));
  const range = high - low;
  const price = data.quote.price;

  const levels = FIB_LEVELS.map((f) => ({
    level: f,
    price: high - range * f,
  }));

  // Find closest fib level
  const closest = levels.reduce((prev, curr) =>
    Math.abs(curr.price - price) < Math.abs(prev.price - price) ? curr : prev
  );

  const pctFromHigh = ((high - price) / high) * 100;

  let signal: "BUY" | "SELL" | "HOLD";
  let detail: string;

  if (price <= levels[2].price && price >= levels[1].price) {
    // Near 38.2%–50%: classic buy zone
    signal = "BUY";
    detail = `Near ${(closest.level * 100).toFixed(1)}% retracement ($${closest.price.toFixed(2)}) — buy zone`;
  } else if (price >= levels[0].price) {
    // Near or above 23.6%: extended, potential reversal
    signal = "SELL";
    detail = `Near ${(closest.level * 100).toFixed(1)}% retracement — extended, ${pctFromHigh.toFixed(1)}% below high`;
  } else {
    signal = "HOLD";
    detail = `At ${(closest.level * 100).toFixed(1)}% level ($${closest.price.toFixed(2)})`;
  }

  return {
    tool: "fibonacci",
    label: "Fibonacci Mean Reversion",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "low",
    detail,
    raw: { high, low, levels, closestLevel: closest, price },
  };
}

function stub(reason: string): ToolResult {
  return { tool: "fibonacci", label: "Fibonacci Mean Reversion", signal: "UNKNOWN", score: 0, weight: "low", detail: reason, raw: {} };
}
