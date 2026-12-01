import type { CSSProperties } from "react";

// Superfície dos cards da fileira de KPIs (KpiCard, GoalSummaryCard,
// RateGoalCard). Um lugar só: antes cada card montava o seu fundo, e cada um
// saía com um tom de preto, uma borda e um brilho diferentes.
//
// Chapado: sem borda, sem linha de luz, sem sombra — borda fina sobre canto
// arredondado deixava o contorno com cara de recorte serrilhado.
//
// O STATUS do card sobe do pé dele, numa tinta bem suave: verde bateu a
// meta, vermelho está longe, âmbar no meio do caminho, azul nos cards que
// não têm meta. Junto com o anel ao lado do número (ProgressRing), o card
// inteiro diz como está sem precisar de barra nem de etiqueta.
//
// O azul cheio é o card herói (TCV Fechado): o azul da marca com um degradê
// só dentro dele mesmo.

export type KpiTint = "good" | "critical" | "warning" | "neutral";

const BASE = "#131417";

// Tinta do pé do card, suave: o anel ao lado do número já diz o status, a
// cor só reforça. Card sem meta ("neutral") desce para um azul-noite leve.
const TINT_BOTTOM: Record<KpiTint, string> = {
  good: "#101f13",
  critical: "#231314",
  warning: "#231d12",
  neutral: "#12162c",
};

export const kpiCardClass =
  "group relative flex h-full min-w-0 flex-col items-start overflow-hidden rounded-2xl p-4";

export function kpiCardSurface(
  surface: "dark" | "blue",
  tint: KpiTint = "neutral"
): { className: string; style: CSSProperties } {
  if (surface === "blue") {
    return {
      className: "",
      style: { backgroundImage: "linear-gradient(160deg, #4a53ec 0%, var(--color-accent-primary) 55%, #3038c4 100%)" },
    };
  }
  return {
    className: "",
    style: { backgroundImage: `linear-gradient(180deg, ${BASE} 50%, ${TINT_BOTTOM[tint]} 100%)` },
  };
}
