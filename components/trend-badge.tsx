import type { KpiSurface } from "@/components/kpi-card";

function pctChange(current: number, previous: number): number | null {
  // No meaningful percentage when there's no baseline to compare against
  // (avoids a misleading "+∞%" jump from a zero previous month).
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function Arrow({ direction }: { direction: "up" | "down" }) {
  return (
    <svg viewBox="0 0 10 10" width="8" height="8" fill="currentColor" aria-hidden>
      {direction === "up" ? <path d="M5 1.5 9 8H1z" /> : <path d="M5 8.5 1 2h8z" />}
    </svg>
  );
}

// Chip de variação: seta + percentual dentro de uma pílula tingida, e o
// "contra o quê" ao lado, em texto calmo. O tom da pílula carrega o sentido
// (subiu/caiu), o resto da linha não compete com o número do card.
const CHIP: Record<KpiSurface, { positive: string; negative: string; neutral: string; label: string }> = {
  dark: {
    positive: "bg-status-good/15 text-status-good-light",
    negative: "bg-status-critical/15 text-status-critical-light",
    neutral: "bg-white/[0.06] text-secondary",
    label: "text-muted",
  },
  blue: {
    positive: "bg-white/20 text-white",
    negative: "bg-black/25 text-white",
    neutral: "bg-white/15 text-white",
    label: "text-white/70",
  },
};

/** "▲ 12,3% vs mês anterior" — não renderiza nada quando não há base de comparação. */
export function TrendBadge({
  current,
  previous,
  label = "vs mês anterior",
  surface = "dark",
}: {
  current: number;
  previous: number;
  label?: string;
  /** Precisa casar com o KpiCard onde o chip está, para a cor continuar legível. */
  surface?: KpiSurface;
}) {
  const change = pctChange(current, previous);
  if (change === null) return null;

  const positive = change >= 0.05;
  const negative = change <= -0.05;
  const tones = CHIP[surface];
  const tone = positive ? tones.positive : negative ? tones.negative : tones.neutral;

  return (
    <span className="mt-3 inline-flex min-w-0 max-w-full items-center gap-2 text-[11.5px]">
      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums ${tone}`}>
        {positive && <Arrow direction="up" />}
        {negative && <Arrow direction="down" />}
        {Math.abs(change).toFixed(1).replace(".", ",")}%
      </span>
      <span className={`truncate ${tones.label}`}>{label}</span>
    </span>
  );
}
