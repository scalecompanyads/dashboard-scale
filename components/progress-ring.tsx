import type { KpiTint } from "@/lib/kpi-surface";

const STROKE: Record<KpiTint, string> = {
  good: "var(--color-status-good)",
  critical: "var(--color-status-critical)",
  warning: "var(--color-status-warning)",
  neutral: "var(--color-accent-light)",
};

/**
 * Anel ao lado do número do card: quanto da META já foi atingido (0–100%).
 *
 * É progresso até a meta, não o número do card repetido — "14,3%" de
 * comparecimento contra meta de 75% vira um anel de 19%. Acima da meta o
 * anel fecha em 100%.
 */
export function ProgressRing({ pct, tint }: { pct: number; tint: KpiTint }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg
      viewBox="0 0 44 44"
      className="shrink-0"
      style={{ width: "clamp(36px, 15cqw, 60px)", height: "clamp(36px, 15cqw, 60px)" }}
      role="img"
      aria-label={`${Math.round(clamped)}% da meta`}
    >
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke={STROKE[tint]}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${(c * clamped) / 100} ${c}`}
        transform="rotate(-90 22 22)"
        className="transition-[stroke-dasharray] duration-500"
      />
      <text
        x="22"
        y="25.5"
        textAnchor="middle"
        fill="#ffffff"
        style={{ font: "700 10.5px var(--font-inter), sans-serif", fontVariantNumeric: "tabular-nums" }}
      >
        {Math.round(clamped)}%
      </text>
    </svg>
  );
}
