// --- Raw market data ---

export interface OHLCVCandle {
  date: string;   // ISO date string e.g. "2024-01-15"
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LiveQuote {
  price: number;
  change: number;       // absolute change
  changePercent: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
  volume: number;
  timestamp: string;
}

export type DataSource = "fmp" | "finnhub" | "alphavantage";

export interface StockData {
  ticker: string;
  daily: OHLCVCandle[];   // ~1 year of daily candles, newest first
  weekly: OHLCVCandle[];  // ~5 years of weekly candles, newest first
  quote: LiveQuote;
  source: DataSource;     // which provider succeeded
  fetchedAt: string;      // ISO timestamp
}

// --- Analysis signals ---

export type SignalValue = "BUY" | "SELL" | "HOLD" | "UNKNOWN";
export type WeightTier = "high" | "low";

export interface ToolResult {
  tool: string;
  label: string;           // human-readable name e.g. "Stage Analyzer"
  signal: SignalValue;
  score: number;           // normalized: +1 | 0 | -1
  weight: WeightTier;
  detail: string;          // short explanation e.g. "Stage 2 Markup"
  raw: Record<string, unknown>; // raw output from the module
}

export interface TickerAnalysis {
  ticker: string;
  results: ToolResult[];
  recommendation: SignalValue;
  confidence: number;       // 0–100
  weightedScore: number;    // raw weighted sum
  summary: string;          // e.g. "7 of 9 tools bullish"
  analyzedAt: string;
}

// --- API request / response ---

export interface AnalyzeRequest {
  tickers: string[];
}

export interface AnalyzeResponse {
  analyses: TickerAnalysis[];
  errors: Record<string, string>; // ticker → error message if any
}

// SSE event payload (one per tool result as it streams in)
export interface SSEToolEvent {
  ticker: string;
  result: ToolResult;
}

export interface SSEDoneEvent {
  ticker: string;
  analysis: TickerAnalysis;
}
