import { BLUE_SURFACE } from "@/lib/glass-panel";

export type KpiAccent = "primary" | "good" | "warning" | "critical" | "muted";
export type KpiSurface = "dark" | "blue";

// Cor do NÚMERO por significado. "primary" fica branco: o azul da marca é
// escuro demais para ler como texto grande sobre o grafite, e o acento azul
// já aparece no card herói e nas abas.
const VALUE_TEXT: Record<KpiAccent, string> = {
  primary: "text-primary",
  good: "text-status-good-light",
  warning: "text-status-warning",
  critical: "text-status-critical-light",
  muted: "text-primary",
};

// O ponto ao lado do rótulo carrega o status do card (meta batida, alerta…)
// sem pintar o card inteiro. Some quando o card não tem status.
const DOT_COLOR: Record<KpiAccent, string | null> = {
  primary: null,
  good: "var(--color-status-good)",
  warning: "var(--color-status-warning)",
  critical: "var(--color-status-critical)",
  muted: null,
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
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: KpiAccent;
  valueColor?: KpiAccent;
  /** Mantido por compatibilidade: a hierarquia agora vem do card azul e do tamanho, não de brilho. */
  featured?: boolean;
  /** "blue" é reservado ao número mais importante da página (ex.: TCV Fechado). Todo o resto fica "dark". */
  surface?: KpiSurface;
  children?: React.ReactNode;
}) {
  void featured;
  const blue = surface === "blue";
  const valueClass = blue ? "text-white" : VALUE_TEXT[valueColor ?? accent];
  const dot = blue ? null : DOT_COLOR[accent];

  return (
    <div
      className={
        "group relative flex h-full min-w-0 flex-col items-start overflow-hidden rounded-card border p-4 transition-colors duration-200 " +
        (blue ? "border-white/10" : "border-white/[0.06] bg-surface-solid hover:border-white/[0.12]")
      }
      style={{ containerType: "inline-size", ...(blue ? { backgroundImage: BLUE_SURFACE } : null) }}
    >
      <div className="mb-3 flex w-full items-start justify-between gap-2">
        <p
          className={`flex min-w-0 items-center gap-2 text-left text-[clamp(12px,2.3cqw,16px)] font-medium leading-snug ${
            blue ? "text-white/80" : "text-secondary"
          }`}
        >
          {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} aria-hidden />}
          <span className="line-clamp-2">{label}</span>
        </p>
        {icon && (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full [&>svg]:h-4 [&>svg]:w-4 ${
              blue ? "bg-white/15 text-white" : "bg-white/[0.05] text-secondary"
            }`}
          >
            {icon}
          </span>
        )}
      </div>

      {/* Tamanho relativo ao próprio card: encolhe em coluna estreita sem
          cortar o número e cresce numa TV em vez de ficar pequeno. */}
      <p
        className={`w-full overflow-hidden whitespace-nowrap text-left font-medium leading-none tracking-tight tabular-nums ${valueClass}`}
        style={{ fontSize: "clamp(1.05rem, 12.5cqw, 4.75rem)" }}
      >
        {value}
      </p>

      {sub && (
        <p
          className={`mt-2 w-full truncate text-left text-[clamp(11px,2.3cqw,15px)] ${blue ? "text-white/70" : "text-muted"}`}
        >
          {sub}
        </p>
      )}
      {children}
    </div>
  );
}
