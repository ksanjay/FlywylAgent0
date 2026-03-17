import type { SignalValue } from "@shared/types";

const COLORS: Record<SignalValue, string> = {
  BUY: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
  SELL: "bg-red-500/20 text-red-400 border-red-500/40",
  HOLD: "bg-yellow-500/20 text-yellow-400 border-yellow-500/40",
  UNKNOWN: "bg-gray-700/40 text-gray-500 border-gray-600/40",
};

interface Props {
  signal: SignalValue;
  size?: "sm" | "lg";
}

export default function SignalBadge({ signal, size = "sm" }: Props) {
  return (
    <span
      className={`inline-flex items-center border rounded font-bold tracking-wide
        ${COLORS[signal]}
        ${size === "lg" ? "px-3 py-1 text-base" : "px-2 py-0.5 text-xs"}`}
    >
      {signal}
    </span>
  );
}
