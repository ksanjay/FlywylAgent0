/**
 * Module registry — runs all analysis modules against shared StockData.
 * Each module is a pure function: StockData → ToolResult.
 * Results are emitted via callback as each module resolves (enables SSE streaming).
 */

import type { StockData, ToolResult } from "../../shared/types.js";

// Placeholder imports — each module will be implemented in its own file
// as we port the logic from the individual repos.

export type ModuleFn = (data: StockData) => Promise<ToolResult>;

// Registry of all analysis modules in run order
// High-weight tools run first so the UI can show the most important signals early
const modules: ModuleFn[] = [
  // HIGH WEIGHT (x3) — implemented first
  (await import("./druckenmiller.js")).analyze,
  (await import("./stage.js")).analyze,
  (await import("./volumeProfiler.js")).analyze,

  // LOW WEIGHT (x1)
  (await import("./hedge.js")).analyze,
  (await import("./hmmRegime.js")).analyze,
  (await import("./hmmPredictor.js")).analyze,
  (await import("./regimeDetection.js")).analyze,
  (await import("./momentum.js")).analyze,
  (await import("./bottomFishing.js")).analyze,
  (await import("./fibonacci.js")).analyze,
];

export async function runAllModules(
  data: StockData,
  onResult: (result: ToolResult) => void
): Promise<ToolResult[]> {
  const results: ToolResult[] = [];

  await Promise.all(
    modules.map(async (fn) => {
      try {
        const result = await fn(data);
        results.push(result);
        onResult(result);
      } catch (err) {
        // Module failure produces an UNKNOWN signal rather than crashing
        const fallback: ToolResult = {
          tool: fn.name || "unknown",
          label: fn.name || "Unknown",
          signal: "UNKNOWN",
          score: 0,
          weight: "low",
          detail: err instanceof Error ? err.message : "Module error",
          raw: {},
        };
        results.push(fallback);
        onResult(fallback);
      }
    })
  );

  return results;
}
