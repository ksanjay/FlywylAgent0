import type { StreamState } from "../App";
import SignalBadge from "./SignalBadge";
import Recommendation from "./Recommendation";

interface Props {
  state: StreamState;
}

const WEIGHT_LABEL: Record<string, string> = {
  high: "★★★",
  low: "★",
};

export default function ResultsGrid({ state }: Props) {
  return (
    <div className="space-y-8">
      {Object.entries(state).map(([ticker, data]) => (
        <div key={ticker}>
          <h2 className="text-xl font-bold text-white mb-3">
            {ticker}
          </h2>

          {data.error && (
            <div className="p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-400 text-sm mb-4">
              {data.error}
            </div>
          )}

          {data.analysis && <Recommendation analysis={data.analysis} />}

          {data.results.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="text-gray-500 text-xs border-b border-gray-800">
                    <th className="text-left py-2 pr-4 font-medium">Tool</th>
                    <th className="text-left py-2 pr-4 font-medium">Weight</th>
                    <th className="text-left py-2 pr-4 font-medium">Signal</th>
                    <th className="text-left py-2 font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((r) => (
                    <tr
                      key={r.tool}
                      className="border-b border-gray-800/50 hover:bg-gray-900/50 transition-colors"
                    >
                      <td className="py-2 pr-4 text-gray-300">{r.label}</td>
                      <td className="py-2 pr-4 text-yellow-600 text-xs">
                        {WEIGHT_LABEL[r.weight]}
                      </td>
                      <td className="py-2 pr-4">
                        <SignalBadge signal={r.signal} />
                      </td>
                      <td className="py-2 text-gray-400 text-xs">{r.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!data.analysis && !data.error && data.results.length === 0 && (
            <p className="text-gray-500 text-sm animate-pulse">Fetching data...</p>
          )}
        </div>
      ))}
    </div>
  );
}
