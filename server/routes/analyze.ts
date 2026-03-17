/**
 * POST /api/analyze   { tickers: string[] }
 * Streams results back via Server-Sent Events (SSE).
 *
 * SSE event types:
 *   "tool"   — one ToolResult as each module finishes
 *   "done"   — final TickerAnalysis for that ticker
 *   "error"  — { ticker, message } if a ticker failed entirely
 *   "end"    — signals the stream is complete
 */

import { Router, Request, Response } from "express";
import { fetchStockData } from "../data/fetcher.js";
import { runAllModules } from "../modules/index.js";
import { buildRecommendation } from "../modules/scorer.js";
import type { AnalyzeRequest } from "../../shared/types.js";

export const analyzeRouter = Router();

analyzeRouter.post("/analyze", async (req: Request, res: Response) => {
  const { tickers } = req.body as AnalyzeRequest;

  if (!Array.isArray(tickers) || tickers.length === 0) {
    res.status(400).json({ error: "tickers must be a non-empty array" });
    return;
  }

  const unique = [...new Set(tickers.map((t) => t.toUpperCase().trim()))].slice(
    0,
    20 // max 20 tickers per request
  );

  // Set up SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Process tickers sequentially to be gentle on rate limits
  for (const ticker of unique) {
    try {
      // Fetch raw market data once
      const stockData = await fetchStockData(ticker);

      // Run all analysis modules; each calls the callback as it finishes
      const results = await runAllModules(stockData, (result) => {
        send("tool", { ticker, result });
      });

      // Build weighted recommendation
      const analysis = buildRecommendation(ticker, results);
      send("done", { ticker, analysis });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      send("error", { ticker, message });
    }
  }

  send("end", {});
  res.end();
});

// Simple health-check
analyzeRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "FlywylAgent0" });
});
