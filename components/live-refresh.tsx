"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AUTO_SYNC_EVERY_MS, LIVE_CHANNEL, LIVE_EVENT } from "@/lib/sync/live";
import { timeAgo } from "@/lib/format";

// O dashboard se atualiza sozinho. Duas peças:
//
// 1. A cada minuto, com a aba visível, esta tela pede uma rodada automática
//    (/api/sync/auto). O servidor trava por fonte, então não importa quantas
//    telas estejam abertas — no máximo uma rodada por minuto acontece.
//
// 2. Quando QUALQUER rodada muda algo no banco (esta, a de outra tela, o
//    botão "Atualizar" de alguém, o cron), o servidor avisa pelo Realtime do
//    Supabase e toda tela aberta recarrega os dados na hora.
//
// Se o Realtime estiver fora, a peça 1 sozinha ainda resolve: a resposta da
// rodada diz se algo mudou, e a tela que pediu recarrega por conta própria.
//
// router.refresh() relê só os Server Components — filtros, abas e qualquer
// estado da tela continuam onde estavam, e nada pisca.

type LiveStatus = "connecting" | "live" | "offline";

export function LiveRefresh({ lastSuccessAt, hasError }: { lastSuccessAt: string | null; hasError: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const [, setTick] = useState(0);
  const inFlight = useRef(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Vários avisos em sequência (CRM e Meta terminando quase juntos) viram
    // um recarregamento só.
    function scheduleRefresh() {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 800);
    }

    async function requestSync() {
      if (inFlight.current || document.visibilityState !== "visible") return;
      inFlight.current = true;
      try {
        const res = await fetch("/api/sync/auto", { method: "POST" });
        if (res.ok || res.status === 207) {
          const body = (await res.json().catch(() => null)) as { changed?: boolean } | null;
          if (body?.changed) scheduleRefresh();
        }
      } catch {
        // rede caiu — a próxima volta do relógio tenta de novo
      } finally {
        inFlight.current = false;
      }
    }

    const supabase = createClient();
    const channel = supabase
      .channel(LIVE_CHANNEL)
      .on("broadcast", { event: LIVE_EVENT }, () => scheduleRefresh())
      .subscribe((s) => {
        if (s === "SUBSCRIBED") setStatus("live");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setStatus("offline");
      });

    // Aba que volta a ficar visível (TV que acordou, notebook reaberto) pede
    // uma rodada e recarrega na hora, em vez de mostrar o dado de horas atrás
    // até o próximo minuto cheio.
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      scheduleRefresh();
      void requestSync();
    }

    void requestSync();
    const syncTimer = setInterval(requestSync, AUTO_SYNC_EVERY_MS);
    // Só para o "há X min" andar sozinho.
    const tickTimer = setInterval(() => setTick((t) => t + 1), 30_000);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(syncTimer);
      clearInterval(tickTimer);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const live = status === "live" && !hasError;
  const label = hasError ? "Falha na sincronização" : status === "live" ? "Ao vivo" : "Automático";

  return (
    <div
      className="flex items-center gap-1.5 rounded-none border border-hairline bg-black/20 px-2.5 py-1 text-[11.5px] font-medium text-muted"
      title={
        status === "offline"
          ? "Sem conexão em tempo real — o painel continua se atualizando a cada minuto."
          : "O painel se atualiza sozinho quando o CRM muda."
      }
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${hasError ? "bg-status-critical shadow-[0_0_6px_rgba(208,59,59,0.6)]" : live ? "bg-status-good shadow-[0_0_6px_rgba(12,163,12,0.6)]" : "bg-muted"}`}
        aria-hidden
      />
      <span className="hidden sm:inline">{label}</span>
      <span suppressHydrationWarning>
        {timeAgo(lastSuccessAt)}
      </span>
    </div>
  );
}
