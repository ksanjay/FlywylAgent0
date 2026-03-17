import { useState } from "react";

interface Props {
  onSubmit: (tickers: string[]) => void;
  loading: boolean;
}

export default function TickerInput({ onSubmit, loading }: Props) {
  const [value, setValue] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const tickers = value
      .split(/[\s,]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    if (tickers.length > 0) onSubmit(tickers);
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-3 mb-8">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="AAPL, NVDA, TSLA"
        disabled={loading}
        className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-4 py-2.5 text-gray-100
                   placeholder-gray-500 focus:outline-none focus:border-emerald-500 text-sm"
      />
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-700
                   disabled:text-gray-500 text-white rounded-lg text-sm font-semibold transition-colors"
      >
        {loading ? "Analyzing..." : "Analyze"}
      </button>
    </form>
  );
}
