"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtBRL, fmtBRLCompact } from "@/lib/constants";
import { AnimatedNumber } from "@/components/animated-number";
import { ProgressIndicator } from "@/components/progress-indicator";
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
// O % é o herói porque foi o que o time pediu: a meta se lê em percentual, e
// o valor em reais fica de apoio.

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

  return (
    <div
      className="group relative flex h-full min-w-0 flex-col items-start overflow-hidden rounded-card border border-white/[0.06] bg-surface-solid p-4 transition-colors duration-200 hover:border-white/[0.12]"
      style={{ containerType: "inline-size" }}
    >

      {!editing && (
        <button
          onClick={() => setEditing(true)}
          aria-label={`Editar ${label.toLowerCase()}`}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.05] text-secondary opacity-0 transition-[opacity,background-color,color] duration-200 hover:bg-white/10 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
        >
          <EditIcon />
        </button>
      )}

      <p className="mb-3 line-clamp-2 pr-9 text-left text-[clamp(12px,2.3cqw,16px)] font-medium leading-snug text-secondary">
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
          className="relative w-full rounded-[12px] border border-accent-light bg-bg-secondary px-3 py-1.5 text-left font-medium leading-none tabular-nums text-primary outline-none"
          style={{ fontSize: "clamp(1.05rem, 12.5cqw, 4.75rem)" }}
        />
      ) : (
        <span
          className="relative overflow-hidden whitespace-nowrap text-left font-medium leading-none tracking-tight tabular-nums text-primary"
          style={{ fontSize: "clamp(1.05rem, 12.5cqw, 4.75rem)" }}
        >
          <AnimatedNumber value={semMeta ? null : progress.pct} format={{ type: "percent" }} />
        </span>
      )}

      <p className="relative mt-2 text-left text-[clamp(11px,2.3cqw,15px)] tabular-nums text-secondary">
        {editing ? (
          "Enter salva · Esc cancela"
        ) : semMeta ? (
          "sem meta definida"
        ) : (
          <>
            {fmtBRL(progress.achieved)} <span className="text-muted">de {fmtBRLCompact(progress.goal)}</span>
          </>
        )}
      </p>

      {/* Mesma regra do "faltam N" dos cards de taxa: déficit é sempre
          vermelho. O percentual acima pode ficar azul quando está quase lá —
          esta linha, não, porque ela só aparece quando falta dinheiro. */}
      {!editing && !semMeta && (
        <p
          className={
            "relative text-left text-[clamp(11px,2.3cqw,15px)] font-medium tabular-nums " +
            (progress.reached ? "text-status-good-light" : "text-status-critical-light")
          }
        >
          {progress.reached ? "Meta superada" : `Faltam ${fmtBRL(progress.gap)}`}
        </p>
      )}

      {!editing && !semMeta && (
        <div className="relative mt-3 w-full">
          <ProgressIndicator pct={progress.pct} tone={progress.metaTone} />
        </div>
      )}

      {/* Ritmo: a meta é sempre do período INTEIRO, então é aqui que aparece
          quanto dele já se viveu. Sem isso, 60% na segunda-feira e 60% na
          sexta leem igual. */}
      {!editing && showPace && !semMeta && (
        <p className="relative mt-2 text-left text-[clamp(10px,2.1cqw,14px)] text-muted">
          {pace.phase === "futuro"
            ? "período ainda não começou"
            : `ritmo ${pace.elapsedBusinessDays} de ${pace.totalBusinessDays} ${
                pace.totalBusinessDays === 1 ? "dia útil" : "dias úteis"
              } · esperado ${fmtBRLCompact(pace.expected)}`}
        </p>
      )}

      {!editing && periodGoal.source === "derivada" && (
        <p className="relative mt-0.5 text-left text-[clamp(10px,2.1cqw,14px)] text-muted">
          rateio de {fmtBRLCompact(periodGoal.monthlyGoal)} · {periodGoal.businessDays} de {periodGoal.monthBusinessDays}{" "}
          dias úteis
        </p>
      )}

      {!editing && periodGoal.source === "manual" && target.kind === "period" && (
        <button
          onClick={() => post(null)}
          disabled={saving}
          className="relative mt-0.5 text-left text-[clamp(10px,2.1cqw,14px)] text-muted underline decoration-dotted underline-offset-2 transition-colors duration-200 hover:text-white disabled:opacity-50"
        >
          definida manualmente · voltar ao rateio
        </button>
      )}
    </div>
  );
}
