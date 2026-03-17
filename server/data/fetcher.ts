/**
 * Data fetcher — single OHLCV fetch per ticker with fallback chain:
 *   FMP stable API (primary) → Alpha Vantage (fallback)
 *
 * Weekly candles are resampled from daily data — no extra API call needed.
 * Quote: FMP → Finnhub → Alpha Vantage
 *
 * Returns daily (1yr) + weekly (5yr) candles + a live quote.
 * All 10 analysis modules consume this shared dataset — zero duplicate API calls.
 */

import axios from "axios";
import type {
  OHLCVCandle,
  LiveQuote,
  StockData,
  DataSource,
} from "../../shared/types.js";

const FMP_KEY = process.env.FMP_API_KEY!;
const FINNHUB_KEY = process.env.FINNHUB_API_KEY!;
const AV_KEY = process.env.ALPHA_VANTAGE_API_KEY!;

const FMP_BASE = "https://financialmodelingprep.com/stable";
const FINNHUB_BASE = "https://finnhub.io/api/v1";
const AV_BASE = "https://www.alphavantage.co/query";

const http = axios.create({ timeout: 15_000 });

// ─── helpers ────────────────────────────────────────────────────────────────

function sortDesc(candles: OHLCVCandle[]): OHLCVCandle[] {
  return candles.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

/**
 * Resample daily candles to weekly (week ending Sunday/Friday).
 * Groups by ISO week, takes OHLCV aggregate.
 */
function resampleToWeekly(daily: OHLCVCandle[]): OHLCVCandle[] {
  const byWeek: Record<string, OHLCVCandle[]> = {};

  for (const c of daily) {
    const d = new Date(c.date);
    // ISO week key: year + week number
    const day = d.getDay(); // 0=Sun
    const daysToFriday = (5 - day + 7) % 7;
    const friday = new Date(d);
    friday.setDate(d.getDate() + daysToFriday);
    const key = friday.toISOString().split("T")[0];
    if (!byWeek[key]) byWeek[key] = [];
    byWeek[key].push(c);
  }

  return sortDesc(
    Object.entries(byWeek).map(([weekEnd, candles]) => {
      // candles are in desc order; oldest is last in array
      const sorted = candles.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      return {
        date: weekEnd,
        open: sorted[0].open,
        high: Math.max(...sorted.map((c) => c.high)),
        low: Math.min(...sorted.map((c) => c.low)),
        close: sorted[sorted.length - 1].close,
        volume: sorted.reduce((s, c) => s + c.volume, 0),
      };
    })
  );
}

// ─── FMP (stable API) ────────────────────────────────────────────────────────

async function fmpDailyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const url = `${FMP_BASE}/historical-price-eod/full?symbol=${ticker}&apikey=${FMP_KEY}`;
  const { data } = await http.get(url);
  if (!Array.isArray(data) || !data.length) throw new Error("FMP daily: no data");

  return sortDesc(
    data.map((d: Record<string, number | string>) => ({
      date: String(d.date).split("T")[0],
      open: Number(d.open),
      high: Number(d.high),
      low: Number(d.low),
      close: Number(d.close),
      volume: Number(d.volume),
    }))
  );
}

async function fmpQuote(ticker: string): Promise<LiveQuote> {
  const url = `${FMP_BASE}/quote?symbol=${ticker}&apikey=${FMP_KEY}`;
  const { data } = await http.get(url);
  if (!Array.isArray(data) || !data[0]) throw new Error("FMP quote: no data");
  const q = data[0];
  return {
    price: Number(q.price),
    change: Number(q.change),
    changePercent: Number(q.changePercentage),
    high: Number(q.dayHigh),
    low: Number(q.dayLow),
    open: Number(q.open),
    previousClose: Number(q.previousClose),
    volume: Number(q.volume),
    timestamp: new Date().toISOString(),
  };
}

// ─── Alpha Vantage ───────────────────────────────────────────────────────────

type AVDailyEntry = {
  "1. open": string;
  "2. high": string;
  "3. low": string;
  "4. close": string;
  "5. volume": string;
};

type AVWeeklyEntry = {
  "1. open": string;
  "2. high": string;
  "3. low": string;
  "4. close": string;
  "5. volume": string;
};

async function avDailyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const url = `${AV_BASE}?function=TIME_SERIES_DAILY&symbol=${ticker}&outputsize=full&apikey=${AV_KEY}`;
  const { data } = await http.get(url);
  const series = data["Time Series (Daily)"] as
    | Record<string, AVDailyEntry>
    | undefined;
  if (!series) throw new Error(`AV daily: no data (${JSON.stringify(data).slice(0, 200)})`);

  return sortDesc(
    Object.entries(series).map(([date, d]) => ({
      date,
      open: parseFloat(d["1. open"]),
      high: parseFloat(d["2. high"]),
      low: parseFloat(d["3. low"]),
      close: parseFloat(d["4. close"]),
      volume: parseFloat(d["5. volume"]),
    }))
  );
}

async function avWeeklyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const url = `${AV_BASE}?function=TIME_SERIES_WEEKLY&symbol=${ticker}&apikey=${AV_KEY}`;
  const { data } = await http.get(url);
  const series = data["Weekly Time Series"] as
    | Record<string, AVWeeklyEntry>
    | undefined;
  if (!series) throw new Error(`AV weekly: no data (${JSON.stringify(data).slice(0, 200)})`);

  return sortDesc(
    Object.entries(series).map(([date, d]) => ({
      date,
      open: parseFloat(d["1. open"]),
      high: parseFloat(d["2. high"]),
      low: parseFloat(d["3. low"]),
      close: parseFloat(d["4. close"]),
      volume: parseFloat(d["5. volume"]),
    }))
  );
}

async function avQuote(ticker: string): Promise<LiveQuote> {
  const url = `${AV_BASE}?function=GLOBAL_QUOTE&symbol=${ticker}&apikey=${AV_KEY}`;
  const { data } = await http.get(url);
  const q = data["Global Quote"] as Record<string, string> | undefined;
  if (!q?.["05. price"]) throw new Error("AV quote: no data");
  return {
    price: parseFloat(q["05. price"]),
    change: parseFloat(q["09. change"]),
    changePercent: parseFloat(q["10. change percent"].replace("%", "")),
    high: parseFloat(q["03. high"]),
    low: parseFloat(q["04. low"]),
    open: parseFloat(q["02. open"]),
    previousClose: parseFloat(q["08. previous close"]),
    volume: parseFloat(q["06. volume"]),
    timestamp: new Date().toISOString(),
  };
}

// ─── Finnhub (quote only — free tier) ───────────────────────────────────────

async function finnhubQuote(ticker: string): Promise<LiveQuote> {
  const url = `${FINNHUB_BASE}/quote?symbol=${ticker}&token=${FINNHUB_KEY}`;
  const { data } = await http.get(url);
  if (!data?.c) throw new Error("Finnhub quote: no data");
  return {
    price: data.c,
    change: data.d,
    changePercent: data.dp,
    high: data.h,
    low: data.l,
    open: data.o,
    previousClose: data.pc,
    volume: 0,
    timestamp: new Date().toISOString(),
  };
}

// ─── Fallback orchestrator ───────────────────────────────────────────────────

async function withFallback<T>(
  label: string,
  fns: Array<{ source: DataSource; fn: () => Promise<T> }>
): Promise<{ value: T; source: DataSource }> {
  const errors: string[] = [];

  for (const { source, fn } of fns) {
    try {
      const value = await fn();
      return { value, source };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${source}: ${msg}`);
      console.warn(`[fetcher] ${label} ${source} failed — ${msg}`);
    }
  }

  throw new Error(
    `[fetcher] All providers failed for ${label}:\n${errors.join("\n")}`
  );
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function fetchStockData(ticker: string): Promise<StockData> {
  const sym = ticker.toUpperCase().trim();

  // Fetch daily candles — FMP gives 5yrs, AV also gives full history
  const dailyResult = await withFallback(`${sym} daily`, [
    { source: "fmp", fn: () => fmpDailyCandles(sym) },
    { source: "alphavantage", fn: () => avDailyCandles(sym) },
  ]);

  // Weekly: resample from daily (saves an API call) — fall back to AV weekly if needed
  let weeklyResult: { value: OHLCVCandle[]; source: DataSource };
  try {
    const weekly = resampleToWeekly(dailyResult.value);
    if (weekly.length < 30) throw new Error("Resampled weekly too short");
    weeklyResult = { value: weekly, source: dailyResult.source };
  } catch {
    weeklyResult = await withFallback(`${sym} weekly`, [
      { source: "alphavantage", fn: () => avWeeklyCandles(sym) },
    ]);
  }

  // Quote: FMP → Finnhub → AV
  const quoteResult = await withFallback(`${sym} quote`, [
    { source: "fmp", fn: () => fmpQuote(sym) },
    { source: "finnhub", fn: () => finnhubQuote(sym) },
    { source: "alphavantage", fn: () => avQuote(sym) },
  ]);

  if (dailyResult.value.length < 50) {
    throw new Error(
      `Insufficient data for ${sym}: only ${dailyResult.value.length} daily candles`
    );
  }

  return {
    ticker: sym,
    daily: dailyResult.value,
    weekly: weeklyResult.value,
    quote: quoteResult.value,
    source: dailyResult.source,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetch multiple tickers in parallel (capped at 5 concurrent).
 */
export async function fetchMultiple(tickers: string[]): Promise<{
  data: Record<string, StockData>;
  errors: Record<string, string>;
}> {
  const CONCURRENCY = 5;
  const data: Record<string, StockData> = {};
  const errors: Record<string, string> = {};

  for (let i = 0; i < tickers.length; i += CONCURRENCY) {
    const chunk = tickers.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (ticker) => {
        try {
          data[ticker.toUpperCase()] = await fetchStockData(ticker);
        } catch (err) {
          errors[ticker.toUpperCase()] =
            err instanceof Error ? err.message : String(err);
        }
      })
    );
  }

  return { data, errors };
}
