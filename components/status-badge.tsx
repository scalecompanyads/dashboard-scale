export type StatusTone = "good" | "warning" | "critical" | "accent" | "neutral";

// Solid, saturated fills — checked with the dataviz skill's contrast() helper
// against each exact status hex. Dark ink reads best on every tone except
// critical (its red is dark enough that white text clears 4.5:1 while dark
// ink only reaches ~4:1).
const TONE_CLASSES: Record<StatusTone, string> = {
  good: "bg-status-good/15 text-status-good-light",
  warning: "bg-status-warning/15 text-status-warning",
  critical: "bg-status-critical/15 text-status-critical-light",
  accent: "bg-accent-light/15 text-accent-pale",
  neutral: "bg-white/[0.06] text-secondary",
};

export function StatusBadge({ label, tone = "neutral" }: { label: React.ReactNode; tone?: StatusTone }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[12px] font-medium tabular-nums ${TONE_CLASSES[tone]}`}>
      {label}
    </span>
  );
}

/** Consistent good/accent/critical thresholds for conversion-style percentages, shared across tables/funnel. */
export function toneFromPct(pct: number): StatusTone {
  if (pct >= 50) return "good";
  if (pct >= 20) return "accent";
  return "critical";
}

export function PctBadge({ num, den }: { num: number; den: number }) {
  if (!den) return <StatusBadge label="—" tone="accent" />;
  const pct = (num / den) * 100;
  return <StatusBadge label={`${pct.toFixed(1)}%`} tone={toneFromPct(pct)} />;
}
