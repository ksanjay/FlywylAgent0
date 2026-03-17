/**
 * Druckenmiller 2nd Order ROC — "Time to Buy?"
 * HIGH WEIGHT (x3)
 *
 * Logic: compute 3-month ROC (velocity) and 1-month ROC (acceleration).
 * Druckenmiller's method: buy when acceleration is positive after a dip.
 *
 * TODO: port full logic from ksanjay/Druckenmiller-2nd-Order-ROC-
 */

import type { StockData, ToolResult } from "../../shared/types.js";

export async function analyze(data: StockData): Promise<ToolResult> {
  const closes = data.daily.map((c) => c.close);

  if (closes.length < 90) {
    return stub("Insufficient data for 2nd Order ROC calculation");
  }

  // 3-month ROC (velocity): (close_now - close_63) / close_63
  const velocity = (closes[0] - closes[63]) / closes[63];

  // 1-month ROC (acceleration): (close_now - close_21) / close_21
  const acceleration = (closes[0] - closes[21]) / closes[21];

  // 1-week momentum
  const shortMomentum = (closes[0] - closes[5]) / closes[5];

  let signal: "BUY" | "SELL" | "HOLD";
  let detail: string;

  if (acceleration > 0.02 && velocity > 0) {
    signal = "BUY";
    detail = `Accelerating: velocity ${(velocity * 100).toFixed(1)}%, accel ${(acceleration * 100).toFixed(1)}%`;
  } else if (acceleration < -0.02 && velocity < 0) {
    signal = "SELL";
    detail = `Decelerating: velocity ${(velocity * 100).toFixed(1)}%, accel ${(acceleration * 100).toFixed(1)}%`;
  } else {
    signal = "HOLD";
    detail = `Neutral: velocity ${(velocity * 100).toFixed(1)}%, accel ${(acceleration * 100).toFixed(1)}%`;
  }

  return {
    tool: "druckenmiller",
    label: "Time to Buy? (Druckenmiller)",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "high",
    detail,
    raw: { velocity, acceleration, shortMomentum },
  };
}

function stub(reason: string): ToolResult {
  return {
    tool: "druckenmiller",
    label: "Time to Buy? (Druckenmiller)",
    signal: "UNKNOWN",
    score: 0,
    weight: "high",
    detail: reason,
    raw: {},
  };
}
