import type { TickerAnalysis } from "@shared/types";
import SignalBadge from "./SignalBadge";

interface Props {
  analysis: TickerAnalysis;
}

export default function Recommendation({ analysis }: Props) {
  return (
    <div className="flex items-center gap-4 p-4 bg-gray-900 rounded-xl border border-gray-800 mb-4">
      <div>
        <p className="text-xs text-gray-500 mb-1">Final Recommendation</p>
        <SignalBadge signal={analysis.recommendation} size="lg" />
      </div>
      <div className="border-l border-gray-700 pl-4">
        <p className="text-xs text-gray-400">{analysis.summary}</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Confidence {analysis.confidence}% · Score {analysis.weightedScore > 0 ? "+" : ""}{analysis.weightedScore}
        </p>
      </div>
    </div>
  );
}
