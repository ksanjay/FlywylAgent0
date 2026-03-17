import { useState } from "react";
import TickerInput from "./components/TickerInput";
import ResultsGrid from "./components/ResultsGrid";
import type { TickerAnalysis, ToolResult } from "@shared/types";

export type StreamState = {
  [ticker: string]: {
    results: ToolResult[];
    analysis?: TickerAnalysis;
    error?: string;
  };
};

export default function App() {
  const [streaming, setStreaming] = useState(false);
  const [state, setState] = useState<StreamState>({});

  function handleSubmit(tickers: string[]) {
    setStreaming(true);
    setState({});

    const es = new EventSource(
      `/api/analyze-stream?tickers=${tickers.join(",")}`
    );

    // POST via fetch + SSE requires a small workaround:
    // We use a POST to /api/analyze and read the SSE response body as a stream.
    es.close(); // close the dummy EventSource

    const controller = new AbortController();

    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tickers }),
      signal: controller.signal,
    }).then(async (res) => {
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        let eventType = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith("data: ")) {
            const payload = JSON.parse(line.slice(6));

            if (eventType === "tool") {
              setState((prev) => ({
                ...prev,
                [payload.ticker]: {
                  ...prev[payload.ticker],
                  results: [
                    ...(prev[payload.ticker]?.results ?? []),
                    payload.result,
                  ],
                },
              }));
            } else if (eventType === "done") {
              setState((prev) => ({
                ...prev,
                [payload.ticker]: {
                  ...prev[payload.ticker],
                  analysis: payload.analysis,
                },
              }));
            } else if (eventType === "error") {
              setState((prev) => ({
                ...prev,
                [payload.ticker]: {
                  results: [],
                  error: payload.message,
                },
              }));
            } else if (eventType === "end") {
              setStreaming(false);
            }
          }
        }
      }
      setStreaming(false);
    });
  }

  return (
    <div className="min-h-screen p-6 max-w-7xl mx-auto">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-emerald-400 tracking-tight">
          FlywylAgent0
        </h1>
        <p className="text-gray-400 text-sm mt-1">
          Multi-tool stock analysis &amp; weighted BUY / SELL / HOLD signals
        </p>
      </header>

      <TickerInput onSubmit={handleSubmit} loading={streaming} />

      {Object.keys(state).length > 0 && (
        <ResultsGrid state={state} />
      )}
    </div>
  );
}
