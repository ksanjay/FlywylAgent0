/**
 * Volume Profiler — "Volume Profiler"
 * HIGH WEIGHT (x3)
 *
 * Computes Point of Control (POC), Value Area High/Low (VAH/VAL).
 * Signal:
 *   Price > VAH → BUY (breakout above value area)
 *   Price < VAL → SELL (breakdown below value area)
 *   VAL < Price < VAH → HOLD (inside value area)
 *
 * Source: ksanjay/Volume_Profiler_Prod (already has REST API at /api/analyze/:ticker)
 * We run the computation inline here using the shared OHLCV data.
 */

import type { StockData, ToolResult, OHLCVCandle } from "../../shared/types.js";

const PRICE_BUCKETS = 50;
const VALUE_AREA_PCT = 0.70; // 70% of total volume

function buildVolumeProfile(
  candles: OHLCVCandle[]
): { poc: number; vah: number; val: number; lvns: number[] } {
  if (!candles.length) throw new Error("No candles");

  const low = Math.min(...candles.map((c) => c.low));
  const high = Math.max(...candles.map((c) => c.high));
  const bucketSize = (high - low) / PRICE_BUCKETS;

  const buckets: number[] = new Array(PRICE_BUCKETS).fill(0);

  for (const c of candles) {
    // Distribute candle's volume across price buckets it spans
    const fromBucket = Math.floor((c.low - low) / bucketSize);
    const toBucket = Math.min(
      Math.floor((c.high - low) / bucketSize),
      PRICE_BUCKETS - 1
    );
    const span = Math.max(1, toBucket - fromBucket + 1);
    const volPerBucket = c.volume / span;

    for (let b = fromBucket; b <= toBucket; b++) {
      buckets[b] = (buckets[b] ?? 0) + volPerBucket;
    }
  }

  // Point of Control = bucket with highest volume
  const pocIdx = buckets.indexOf(Math.max(...buckets));
  const poc = low + pocIdx * bucketSize + bucketSize / 2;

  // Value Area: expand from POC until 70% of total volume is covered
  const totalVol = buckets.reduce((a, b) => a + b, 0);
  const target = totalVol * VALUE_AREA_PCT;

  let covered = buckets[pocIdx] ?? 0;
  let lo = pocIdx;
  let hi = pocIdx;

  while (covered < target && (lo > 0 || hi < PRICE_BUCKETS - 1)) {
    const addLow = lo > 0 ? (buckets[lo - 1] ?? 0) : -Infinity;
    const addHigh = hi < PRICE_BUCKETS - 1 ? (buckets[hi + 1] ?? 0) : -Infinity;

    if (addLow > addHigh) {
      covered += addLow;
      lo--;
    } else {
      covered += addHigh;
      hi++;
    }
  }

  const vah = low + hi * bucketSize + bucketSize;
  const val = low + lo * bucketSize;

  // Low Volume Nodes: buckets with < 20% of POC volume
  const pocVol = buckets[pocIdx] ?? 0;
  const lvns = buckets
    .map((v, i) => ({ price: low + i * bucketSize + bucketSize / 2, vol: v }))
    .filter((b) => b.vol < pocVol * 0.2)
    .map((b) => parseFloat(b.price.toFixed(2)));

  return { poc, vah, val, lvns };
}

export async function analyze(data: StockData): Promise<ToolResult> {
  const candles = data.daily.slice(0, 90); // 90-day look-back

  if (candles.length < 20) {
    return stub("Insufficient data for volume profile");
  }

  try {
    const { poc, vah, val, lvns } = buildVolumeProfile(candles);
    const price = data.quote.price;

    let signal: "BUY" | "SELL" | "HOLD";
    let detail: string;

    if (price > vah) {
      signal = "BUY";
      detail = `Price $${price.toFixed(2)} above VAH $${vah.toFixed(2)} | POC $${poc.toFixed(2)}`;
    } else if (price < val) {
      signal = "SELL";
      detail = `Price $${price.toFixed(2)} below VAL $${val.toFixed(2)} | POC $${poc.toFixed(2)}`;
    } else {
      signal = "HOLD";
      detail = `Price $${price.toFixed(2)} inside value area [$${val.toFixed(2)}–$${vah.toFixed(2)}] | POC $${poc.toFixed(2)}`;
    }

    return {
      tool: "volumeProfiler",
      label: "Volume Profiler",
      signal,
      score: signal === "BUY" ? 1 : signal === "SELL" ? -1 : 0,
      weight: "high",
      detail,
      raw: { poc, vah, val, lvns: lvns.slice(0, 5), price },
    };
  } catch (err) {
    return stub(err instanceof Error ? err.message : "Calculation error");
  }
}

function stub(reason: string): ToolResult {
  return {
    tool: "volumeProfiler",
    label: "Volume Profiler",
    signal: "UNKNOWN",
    score: 0,
    weight: "high",
    detail: reason,
    raw: {},
  };
}
