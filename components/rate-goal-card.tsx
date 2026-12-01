"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatedNumber } from "@/components/animated-number";
import { kpiCardClass, kpiCardSurface } from "@/lib/kpi-surface";
import { ProgressRing } from "@/components/progress-ring";
import type { KpiTint } from "@/lib/kpi-surface";
import type { RateProgress } from "@/lib/metrics/goal-pacing";
import type { GoalAccent } from "@/lib/metrics/goal-pacing";

// Card de uma conversão do funil: a taxa realizada é o número grande, a meta
// fica editável na linha de apoio, e embaixo o que fazer para bater.
//
// É o inverso do GoalSummaryCard, e de propósito. Lá o herói é o percentual
// da meta de faturamento, porque é um número que o time NEGOCIA e persegue em
// reais. Aqui o herói é o resultado, porque uma taxa se lê sozinha ("38% dos
// leads marcaram") e a meta é a régua ao lado.
//
// A meta nunca fica vazia: sem valor gravado vale o padrão do time
// (META_PADRAO). "Padrão" devolve a ele em vez de zerar.

// Status -> tinta do card e cor do anel. "primary" é o "quase lá" (ver
// rateProgress): fica no âmbar, entre o verde de bateu e o vermelho de longe.
const TINT: Record<GoalAccent, KpiTint> = {
  good: "good",
  primary: "warning",
  critical: "critical",
  muted: "neutral",
};

export function RateGoalCard({
  label,
  monthKey,
  metric,
  progress,
  isDefault,
  done,
  of,
  ofLabel,
  neededLabel,
}: {
  label: string;
  monthKey: string;
  metric: "agendamento" | "comparecimento" | "conversao";
  progress: RateProgress;
  /** true quando a meta veio do padrão do time e não de um valor digitado. */
  isDefault: boolean;
  done: number;
  of: number;
  /** O denominador por extenso: "leads", "agendadas", "realizadas". */
  ofLabel: string;
  /** O que falta, por extenso: "agendamentos", "comparecimentos", "fechamentos". */
  neededLabel: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(progress.target));
  const [saving, setSaving] = useState(false);

  async function post(goalValue: number | null) {
    setSaving(true);
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month: monthKey, metric, goalValue }),
    });
    setSaving(false);
    setEditing(false);
    router.refresh();
  }

  async function save() {
    const parsed = parseFloat(value);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
      setValue(String(progress.target));
      setEditing(false);
      return;
    }
    await post(parsed);
  }

  // Sem denominador não há o que comparar com a meta: card neutro.
  const tint: KpiTint = of > 0 ? (progress.reached ? "good" : TINT[progress.accent]) : "neutral";
  // O anel é o progresso até a META, não a taxa de novo: 14,3% contra meta
  // de 75% é um anel de 19%.
  const toGoal = progress.target > 0 ? (progress.rate / progress.target) * 100 : 0;
  const surface = kpiCardSurface("dark", tint);

  return (
    <div className={`${kpiCardClass} ${surface.className}`} style={{ containerType: "inline-size", ...surface.style }}>
      <p
        className="relative mb-1.5 w-full truncate text-left font-display text-[clamp(10px,2.1cqw,15px)] font-bold uppercase leading-snug tracking-wider text-white"
        title={label}
      >
        {label}
      </p>

      <div className="relative mt-1 flex w-full items-center justify-between gap-2">
        <span
          className="relative min-w-0 overflow-hidden whitespace-nowrap text-left font-extrabold leading-none tracking-tight tabular-nums text-primary"
          style={{ fontSize: "clamp(1.05rem, 13cqw, 5rem)" }}
        >
          <AnimatedNumber value={of > 0 ? progress.rate : null} format={{ type: "percent", decimals: 1 }} />
        </span>
        {of > 0 && <ProgressRing pct={toGoal} tint={tint} />}
      </div>

      {/* Base da taxa e a meta na mesma linha. A meta se edita clicando nela. */}
      <div className="relative mt-1 flex w-full flex-wrap items-center gap-x-1.5 text-left text-[clamp(11px,2.4cqw,16px)] font-medium text-secondary">
        <span className="tabular-nums">
          {done} de {of} {ofLabel}
        </span>
        <span aria-hidden className="text-muted">
          ·
        </span>
        {editing ? (
          <span className="inline-flex items-center gap-1 text-muted">
            meta
            <input
              autoFocus
              type="number"
              min={0}
              max={100}
              step={1}
              value={value}
              disabled={saving}
              onChange={(e) => setValue(e.target.value)}
              onBlur={save}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") {
                  setValue(String(progress.target));
                  setEditing(false);
                }
              }}
              className="w-12 rounded-md border border-accent-primary bg-canvas px-1 py-0.5 text-left font-bold tabular-nums text-primary outline-none"
            />
          </span>
        ) : (
          <button
            onClick={() => setEditing(true)}
            aria-label={`Editar meta de ${label.toLowerCase()}`}
            title="Editar meta"
            className="tabular-nums text-muted underline decoration-transparent decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-white hover:decoration-current"
          >
            meta {Math.round(progress.target)}%
          </button>
        )}
      </div>

      {/* A linha acionável: onde se está é o número grande, o que fazer é
          aqui. Déficit é SEMPRE vermelho, mesmo com a taxa quase lá — esta
          linha só existe quando falta alguma coisa, e pintá-la de outra cor
          faria uma pendência parecer informação. */}
      {!editing && (
        <p className="relative mt-0.5 text-left text-[clamp(10px,2.2cqw,15px)] font-bold tabular-nums">
          {progress.reached ? (
            <span className="text-status-good">✓ meta batida</span>
          ) : progress.needed !== null ? (
            <span className="text-status-critical-light">
              {progress.needed === 1 ? "falta" : "faltam"} {progress.needed} {progress.needed === 1 ? neededLabel.replace(/s$/, "") : neededLabel}
            </span>
          ) : (
            <span className="text-muted">sem base para calcular</span>
          )}
        </p>
      )}

      {!isDefault && !editing && (
        <button
          onClick={() => post(null)}
          disabled={saving}
          className="relative mt-auto pt-2 text-left text-[clamp(10px,2.1cqw,14px)] font-medium text-muted underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-white disabled:opacity-50"
        >
          voltar ao padrão
        </button>
      )}
    </div>
  );
}
