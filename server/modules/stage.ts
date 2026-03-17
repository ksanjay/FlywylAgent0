/**
 * Stage Analyzer — "What Stage?" (Stan Weinstein)
 * HIGH WEIGHT (x3)
 *
 * Uses WEEKLY data. Classifies into:
 *   Stage 1 — Basing         → HOLD
 *   Stage 2 — Markup         → BUY
 *   Stage 3 — Topping        → HOLD
 *   Stage 4 — Markdown       → SELL
 *
 * Key indicator: price vs. 30-week SMA
 *
 * TODO: port full logic from ksanjay/Stage_Analyzer
 */

import type { StockData, ToolResult } from "../../shared/types.js";

function sma(values: number[], period: number): number {
  const slice = values.slice(0, period);
  if (slice.length < period) return NaN;
  return slice.reduce((a, b) => a + b, 0) / period;
}

export async function analyze(data: StockData): Promise<ToolResult> {
  const weekly = data.weekly;

  if (weekly.length < 35) {
    return stub("Insufficient weekly data for Stage Analysis");
  }

  const closes = weekly.map((c) => c.close);
  const volumes = weekly.map((c) => c.volume);

  const sma30 = sma(closes, 30);
  const sma10 = sma(closes, 10);
  const currentClose = closes[0];
  const pctAboveSma30 = ((currentClose - sma30) / sma30) * 100;

  // SMA slope: compare current sma30 vs sma30 from 4 weeks ago
  const sma30_4wAgo = sma(closes.slice(4), 30);
  const smaSlope = sma30 - sma30_4wAgo;

  // Volume trend: avg volume last 4 weeks vs prior 4 weeks
  const recentVol = volumes.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  const priorVol = volumes.slice(4, 8).reduce((a, b) => a + b, 0) / 4;
  const volExpanding = recentVol > priorVol;

  let stage: number;
  let signal: "BUY" | "SELL" | "HOLD";
  let stageLabel: string;

  if (currentClose > sma30 && smaSlope > 0 && sma10 > sma30) {
    stage = 2;
    stageLabel = "Stage 2 — Markup";
    signal = "BUY";
  } else if (currentClose < sma30 && smaSlope < 0 && sma10 < sma30) {
    stage = 4;
    stageLabel = "Stage 4 — Markdown";
    signal = "SELL";
  } else if (currentClose > sma30 && smaSlope <= 0) {
    stage = 3;
    stageLabel = "Stage 3 — Topping";
    signal = "HOLD";
  } else {
    stage = 1;
    stageLabel = "Stage 1 — Basing";
    signal = "HOLD";
  }

  return {
    tool: "stage",
    label: "What Stage? (Weinstein)",
    signal,
    score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
    weight: "high",
    detail: `${stageLabel} | ${pctAboveSma30.toFixed(1)}% vs 30wk SMA | Vol ${volExpanding ? "expanding" : "contracting"}`,
    raw: { stage, sma30, sma10, smaSlope, pctAboveSma30, volExpanding },
  };
}

function stub(reason: string): ToolResult {
  return {
    tool: "stage",
    label: "What Stage? (Weinstein)",
    signal: "UNKNOWN",
    score: 0,
    weight: "high",
    detail: reason,
    raw: {},
  };
}
