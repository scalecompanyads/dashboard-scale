import type { StatusTone } from "@/components/status-badge";

const FILL_CLASSES: Record<StatusTone, string> = {
  good: "bg-status-good",
  warning: "bg-status-warning",
  critical: "bg-status-critical",
  accent: "bg-accent-light",
  neutral: "bg-hairline-strong",
};

export function ProgressIndicator({ pct, tone = "accent" }: { pct: number; tone?: StatusTone }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`stripes h-full rounded-full transition-[width] duration-300 ${FILL_CLASSES[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
