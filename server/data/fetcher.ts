/**
 * Data fetcher — single OHLCV fetch per ticker with fallback chain:
 *   FMP (primary) → Finnhub → Alpha Vantage (last resort)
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

const FMP_BASE = "https://financialmodelingprep.com/api/v3";
const FINNHUB_BASE = "https://finnhub.io/api/v1";
const AV_BASE = "https://www.alphavantage.co/query";

const http = axios.create({ timeout: 15_000 });

// ─── helpers ────────────────────────────────────────────────────────────────

function unixNow(): number {
  return Math.floor(Date.now() / 1000);
}

function unixDaysAgo(days: number): number {
  return unixNow() - days * 86_400;
}

function sortDesc(candles: OHLCVCandle[]): OHLCVCandle[] {
  return candles.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

// ─── FMP ────────────────────────────────────────────────────────────────────

async function fmpDailyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const url = `${FMP_BASE}/historical-price-full/${ticker}?timeseries=365&apikey=${FMP_KEY}`;
  const { data } = await http.get(url);
  if (!data?.historical?.length) throw new Error("FMP daily: no data");

  return sortDesc(
    data.historical.map((d: Record<string, number | string>) => ({
      date: String(d.date),
      open: Number(d.open),
      high: Number(d.high),
      low: Number(d.low),
      close: Number(d.close),
      volume: Number(d.volume),
    }))
  );
}

async function fmpWeeklyCandles(ticker: string): Promise<OHLCVCandle[]> {
  // FMP returns weekly OHLCV via the chart endpoint
  const url = `${FMP_BASE}/historical-chart/1week/${ticker}?apikey=${FMP_KEY}`;
  const { data } = await http.get(url);
  if (!Array.isArray(data) || !data.length)
    throw new Error("FMP weekly: no data");

  return sortDesc(
    data.map((d: Record<string, number | string>) => ({
      date: String(d.date).split(" ")[0], // strip time component
      open: Number(d.open),
      high: Number(d.high),
      low: Number(d.low),
      close: Number(d.close),
      volume: Number(d.volume),
    }))
  );
}

async function fmpQuote(ticker: string): Promise<LiveQuote> {
  const url = `${FMP_BASE}/quote/${ticker}?apikey=${FMP_KEY}`;
  const { data } = await http.get(url);
  if (!Array.isArray(data) || !data[0]) throw new Error("FMP quote: no data");
  const q = data[0];
  return {
    price: Number(q.price),
    change: Number(q.change),
    changePercent: Number(q.changesPercentage),
    high: Number(q.dayHigh),
    low: Number(q.dayLow),
    open: Number(q.open),
    previousClose: Number(q.previousClose),
    volume: Number(q.volume),
    timestamp: new Date().toISOString(),
  };
}

// ─── Finnhub ─────────────────────────────────────────────────────────────────

async function finnhubDailyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const from = unixDaysAgo(365);
  const to = unixNow();
  const url = `${FINNHUB_BASE}/stock/candle?symbol=${ticker}&resolution=D&from=${from}&to=${to}&token=${FINNHUB_KEY}`;
  const { data } = await http.get(url);
  if (data.s !== "ok" || !data.c?.length)
    throw new Error("Finnhub daily: no data");

  return sortDesc(
    (data.t as number[]).map((ts: number, i: number) => ({
      date: new Date(ts * 1000).toISOString().split("T")[0],
      open: data.o[i],
      high: data.h[i],
      low: data.l[i],
      close: data.c[i],
      volume: data.v[i],
    }))
  );
}

async function finnhubWeeklyCandles(ticker: string): Promise<OHLCVCandle[]> {
  const from = unixDaysAgo(365 * 5);
  const to = unixNow();
  const url = `${FINNHUB_BASE}/stock/candle?symbol=${ticker}&resolution=W&from=${from}&to=${to}&token=${FINNHUB_KEY}`;
  const { data } = await http.get(url);
  if (data.s !== "ok" || !data.c?.length)
    throw new Error("Finnhub weekly: no data");

  return sortDesc(
    (data.t as number[]).map((ts: number, i: number) => ({
      date: new Date(ts * 1000).toISOString().split("T")[0],
      open: data.o[i],
      high: data.h[i],
      low: data.l[i],
      close: data.c[i],
      volume: data.v[i],
    }))
  );
}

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
    volume: 0, // Finnhub basic quote doesn't return volume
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
  const url = `${AV_BASE}?function=TIME_SERIES_DAILY&symbol=${ticker}&outputsize=compact&apikey=${AV_KEY}`;
  const { data } = await http.get(url);
  const series = data["Time Series (Daily)"] as
    | Record<string, AVDailyEntry>
    | undefined;
  if (!series) throw new Error("AV daily: no data");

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
  if (!series) throw new Error("AV weekly: no data");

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

// ─── Fallback orchestrator ───────────────────────────────────────────────────

async function withFallback<T>(
  label: string,
  fns: Array<() => Promise<T>>
): Promise<{ value: T; source: DataSource }> {
  const sources: DataSource[] = ["fmp", "finnhub", "alphavantage"];
  const errors: string[] = [];

  for (let i = 0; i < fns.length; i++) {
    try {
      const value = await fns[i]();
      return { value, source: sources[i] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${sources[i]}: ${msg}`);
      console.warn(`[fetcher] ${label} ${sources[i]} failed — ${msg}`);
    }
  }

  throw new Error(
    `[fetcher] All providers failed for ${label}:\n${errors.join("\n")}`
  );
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function fetchStockData(ticker: string): Promise<StockData> {
  const sym = ticker.toUpperCase().trim();

  const [dailyResult, weeklyResult, quoteResult] = await Promise.all([
    withFallback(`${sym} daily`, [
      () => fmpDailyCandles(sym),
      () => finnhubDailyCandles(sym),
      () => avDailyCandles(sym),
    ]),
    withFallback(`${sym} weekly`, [
      () => fmpWeeklyCandles(sym),
      () => finnhubWeeklyCandles(sym),
      () => avWeeklyCandles(sym),
    ]),
    withFallback(`${sym} quote`, [
      () => fmpQuote(sym),
      () => finnhubQuote(sym),
      () => avQuote(sym),
    ]),
  ]);

  // Sanity check — need at least 50 daily candles for meaningful analysis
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
 * Fetch multiple tickers in parallel (capped at 5 concurrent to respect rate limits).
 * Returns { data, errors } — partial failures don't abort the whole batch.
 */
export async function fetchMultiple(tickers: string[]): Promise<{
  data: Record<string, StockData>;
  errors: Record<string, string>;
}> {
  const CONCURRENCY = 5;
  const data: Record<string, StockData> = {};
  const errors: Record<string, string> = {};

  // Process in chunks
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
