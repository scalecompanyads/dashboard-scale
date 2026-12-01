import { kpiCardClass, kpiCardSurface, type KpiTint } from "@/lib/kpi-surface";
import { ProgressRing } from "@/components/progress-ring";

export type KpiAccent = "primary" | "good" | "warning" | "critical" | "muted";
export type KpiSurface = "dark" | "blue";

const ICON_BADGE_DARK: Record<KpiAccent, string> = {
  primary: "bg-accent-primary/15 text-accent-light",
  good: "bg-status-good/15 text-status-good",
  warning: "bg-status-warning/15 text-status-warning",
  critical: "bg-status-critical/15 text-status-critical",
  muted: "bg-white/[0.06] text-secondary",
};

const VALUE_TEXT: Record<KpiAccent, string> = {
  primary: "text-primary",
  good: "text-status-good",
  warning: "text-status-warning",
  critical: "text-status-critical",
  muted: "text-primary",
};

// A tinta que sobe do pé do card (ver lib/kpi-surface.ts) vem do mesmo
// "accent" que já pinta o número: status vira cor de card; sem status, azul.
const ACCENT_TINT: Record<KpiAccent, KpiTint> = {
  primary: "neutral",
  muted: "neutral",
  good: "good",
  warning: "warning",
  critical: "critical",
};

export function KpiCard({
  label,
  value,
  sub,
  icon,
  accent = "primary",
  valueColor,
  featured = false,
  surface = "dark",
  children,
  ring,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: KpiAccent;
  valueColor?: KpiAccent;
  /** Reserve the stronger glow + tinted surface for the 3-4 cards that matter most (TCV, Meta, % Realizada, Gap). */
  featured?: boolean;
  /** "blue" is reserved for the single most important stat on the page (e.g. TCV Fechado) — a deliberate one-off highlight, not something derived automatically from accent/featured. Every other card stays "dark". */
  surface?: KpiSurface;
  children?: React.ReactNode;
  /** Anel de progresso até a meta, ao lado do número (0–100). Só para cards que TÊM meta. */
  ring?: number;
}) {
  void featured;
  // Rótulo sempre branco: o azul da marca é escuro demais para caixa alta em
  // corpo pequeno sobre o card preto. A cor de status continua aparecendo na
  // tinta do pé do card, no valor e no badge do ícone — o título não precisa dela.
  const labelClass = "text-white";
  const valueClass = surface === "blue" ? "text-white" : VALUE_TEXT[valueColor ?? accent];
  const subClass = surface === "blue" ? "text-white/75" : "text-secondary";
  const iconBadgeClass = surface === "blue" ? "bg-white/15 text-white" : ICON_BADGE_DARK[accent];
  const tint = ACCENT_TINT[accent];
  const skin = kpiCardSurface(surface, tint);

  return (
    <div
      className={`${kpiCardClass} ${skin.className}`}
      style={{ containerType: "inline-size", ...skin.style }}
    >

      {icon ? (
        // icon sits above the title (its own row) with real breathing room
        // below it — cramming it beside the title left them touching
        <>
          <span className={`relative mb-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconBadgeClass}`}>
            <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
          </span>
          <p
            className={`font-display relative mb-1.5 line-clamp-2 w-full text-left font-bold uppercase leading-snug tracking-wider ${labelClass} ${
              "text-[clamp(10px,2.1cqw,15px)]"
            }`}
          >
            {label}
          </p>
        </>
      ) : (
        <div className="relative mb-1.5 flex w-full items-start justify-start gap-1.5">
          <p
            className={`font-display line-clamp-2 text-left font-bold uppercase leading-snug tracking-wider ${labelClass} ${
              "text-[clamp(10px,2.1cqw,15px)]"
            }`}
          >
            {label}
          </p>
        </div>
      )}

      {/* fluid, container-relative size: shrinks to fit narrow grid columns
          (never truncates/ellipsis) and grows well past the old fixed cap
          on wide layouts/TV screens instead of staying small. Same clamp
          for every card — featured/non-featured hierarchy already comes
          through via the icon/title treatment and glow, not value size. */}
      <div className="relative mt-1 flex w-full items-center justify-between gap-2">
        <p
          className={`relative min-w-0 overflow-hidden whitespace-nowrap text-left font-extrabold leading-none tracking-tight tabular-nums ${valueClass}`}
          style={{ fontSize: "clamp(1.05rem, 13cqw, 5rem)" }}
        >
          {value}
        </p>
        {ring !== undefined && surface === "dark" && <ProgressRing pct={ring} tint={tint} />}
      </div>

      {sub && <p className={`relative mt-1.5 w-full truncate text-left text-[clamp(11px,2.4cqw,16px)] font-medium ${subClass}`}>{sub}</p>}
      {/* Rodapé (variação, barra) preso no fundo: a fileira alinha por baixo. */}
      {children && <div className="relative mt-auto w-full pt-3">{children}</div>}
    </div>
  );
}
