"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtBRL, fmtBRLCompact } from "@/lib/constants";
import { AnimatedNumber } from "@/components/animated-number";
import { kpiCardClass, kpiCardSurface } from "@/lib/kpi-surface";
import { ProgressRing } from "@/components/progress-ring";
import type { KpiTint } from "@/lib/kpi-surface";
import type { GoalProgress, Pace, PeriodGoal } from "@/lib/metrics/goal-pacing";

/**
 * O que este card edita: a meta do MÊS (que o time negocia e que fica em
 * monthly_goals) ou o override de uma SEMANA (a exceção ao rateio, em
 * period_goals).
 *
 * O dia não entra: quem planeja, planeja a semana. No modo Diário a página
 * mostra a produção do dia, mas a meta aqui é a da semana daquele dia.
 */
export type GoalTarget = { kind: "month"; monthKey: string } | { kind: "period"; periodKey: string };

// A meta de faturamento inteira num card só: quanto da meta já saiu (%), de
// quanto para quanto (R$), o que falta, o ritmo, e a meta editável.
//
// Eram quatro cards — "% da Meta", "TCV Fechado", "Meta" e "Gap" — mais a
// metade esquerda da faixa de contexto. Cinco lugares para três números: o
// realizado aparecia três vezes e a meta, três. Juntar não é só economia de
// espaço; é parar de fazer o olho conferir se R$ 28.100 num card é o mesmo
// R$ 28.100 do card ao lado.
//
// O herói é o VALOR fechado. O percentual da meta está no anel ao lado — ter
// os dois em número grande repetiria a mesma informação duas vezes.

/**
 * O status da meta em relação ao RITMO do período: realizado contra o que
 * já deveria estar fechado a esta altura (pace.pacePct). 85% do esperado
 * ainda é "perto"; abaixo disso, atrás. É ele que pinta o card — 40% no dia
 * 10 e 40% no dia 28 não são a mesma notícia.
 */
function paceStatus(semMeta: boolean, progress: GoalProgress, pace: Pace): { tint: KpiTint; label: string | null } {
  if (semMeta) return { tint: "neutral", label: null };
  if (progress.reached) return { tint: "good", label: "meta batida" };
  if (pace.phase === "futuro") return { tint: "neutral", label: "período ainda não começou" };
  if (pace.pacePct === null) return { tint: "neutral", label: null };
  if (pace.pacePct >= 100) return { tint: "good", label: "no ritmo" };
  if (pace.pacePct >= 85) return { tint: "warning", label: "perto do ritmo" };
  return { tint: "critical", label: "abaixo do ritmo" };
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function GoalSummaryCard({
  label,
  target,
  periodGoal,
  progress,
  pace,
  showPace = true,
}: {
  label: string;
  target: GoalTarget;
  periodGoal: PeriodGoal;
  progress: GoalProgress;
  pace: Pace;
  showPace?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(periodGoal.value || ""));
  const [saving, setSaving] = useState(false);

  async function post(goalValue: number | null) {
    setSaving(true);
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        target.kind === "month"
          ? { month: target.monthKey, metric: "tcv", goalValue }
          : { periodType: "week", periodKey: target.periodKey, metric: "tcv", goalValue }
      ),
    });
    setSaving(false);
    setEditing(false);
    router.refresh();
  }

  async function save() {
    const parsed = parseFloat(value);
    if (Number.isNaN(parsed) || parsed < 0) {
      setValue(String(periodGoal.value || ""));
      setEditing(false);
      return;
    }
    await post(parsed);
  }

  const semMeta = periodGoal.source === "ausente";
  const status = paceStatus(semMeta, progress, pace);
  const surface = kpiCardSurface("dark", status.tint);

  return (
    <div className={`${kpiCardClass} ${surface.className}`} style={{ containerType: "inline-size", ...surface.style }}>

      {!editing && (
        <button
          onClick={() => setEditing(true)}
          aria-label={`Editar ${label.toLowerCase()}`}
          title="Editar meta"
          className="absolute right-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-full text-muted opacity-0 transition-opacity duration-200 hover:bg-white/[0.08] hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
        >
          <EditIcon />
        </button>
      )}

      <p className="relative mb-1.5 w-full pr-6 font-display truncate text-left text-[clamp(10px,2.1cqw,15px)] font-bold uppercase leading-snug tracking-wider text-white" title={label}>
        {label}
      </p>

      {editing ? (
        <input
          autoFocus
          type="number"
          min={0}
          step={1000}
          value={value}
          disabled={saving}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              setValue(String(periodGoal.value || ""));
              setEditing(false);
            }
          }}
          className="relative mt-1 w-full rounded-lg border border-accent-primary bg-canvas px-2 py-1 text-left font-bold leading-none tabular-nums text-primary outline-none"
          style={{ fontSize: "clamp(1.05rem, 13cqw, 5rem)" }}
        />
      ) : (
        <div className="relative mt-1 flex w-full items-center justify-between gap-2">
          <span
            className="relative min-w-0 overflow-hidden whitespace-nowrap text-left font-extrabold leading-none tracking-tight tabular-nums text-primary"
            style={{ fontSize: "clamp(1.05rem, 13cqw, 5rem)" }}
          >
            <AnimatedNumber value={progress.achieved} format={{ type: "currency" }} />
          </span>
          {!semMeta && <ProgressRing pct={progress.pct} tint={status.tint} />}
        </div>
      )}

      <p className="relative mt-1.5 text-left text-[clamp(11px,2.4cqw,16px)] font-semibold tabular-nums text-secondary">
        {editing ? (
          "Enter para salvar · Esc para cancelar"
        ) : semMeta ? (
          "sem meta definida"
        ) : (
          <>
            <span className="font-medium text-muted">meta</span> {fmtBRLCompact(progress.goal)}
          </>
        )}
      </p>

      {/* Mesma regra do "faltam N" dos cards de taxa: déficit é sempre
          vermelho. O percentual acima pode ficar azul quando está quase lá —
          esta linha, não, porque ela só aparece quando falta dinheiro. */}
      {!editing && !semMeta && (
        <p
          className={
            "relative text-left text-[clamp(11px,2.3cqw,15px)] font-bold tabular-nums " +
            (progress.reached ? "text-status-good" : "text-status-critical")
          }
        >
          {progress.reached ? "✓ meta superada" : `faltam ${fmtBRL(progress.gap)}`}
        </p>
      )}

      {/* Ritmo, no pé do card: a meta é sempre do período INTEIRO, então é
          aqui que aparece se o realizado está à frente ou atrás do que já
          deveria ter saído até hoje. */}
      {!editing && showPace && !semMeta && (
        <p className="relative mt-auto pt-2 text-left text-[clamp(10px,2.1cqw,14px)] font-medium text-muted">
          {pace.phase === "futuro"
            ? "período ainda não começou"
            : `${status.label ? `${status.label} · ` : ""}esperado ${fmtBRLCompact(pace.expected)} em ${
                pace.elapsedBusinessDays
              } de ${pace.totalBusinessDays} ${pace.totalBusinessDays === 1 ? "dia útil" : "dias úteis"}`}
        </p>
      )}

      {!editing && periodGoal.source === "derivada" && (
        <p className="relative mt-0.5 text-left text-[clamp(10px,2.1cqw,14px)] font-medium text-muted">
          rateio de {fmtBRLCompact(periodGoal.monthlyGoal)} · {periodGoal.businessDays} de {periodGoal.monthBusinessDays}{" "}
          dias úteis
        </p>
      )}

      {!editing && periodGoal.source === "manual" && target.kind === "period" && (
        <button
          onClick={() => post(null)}
          disabled={saving}
          className="relative mt-0.5 text-left text-[clamp(10px,2.1cqw,14px)] font-medium text-muted underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-white disabled:opacity-50"
        >
          definida manualmente · voltar ao rateio
        </button>
      )}
    </div>
  );
}
