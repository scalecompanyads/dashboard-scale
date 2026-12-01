"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={spinning ? "animate-spin" : undefined}
      aria-hidden
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 4v5h-5" />
    </svg>
  );
}

// Com a atualização automática (components/live-refresh.tsx) o botão virou
// exceção, não rotina: força uma rodada completa agora, sem esperar o minuto.
export function SyncButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setPending(true);
    setFailed(false);
    try {
      const res = await fetch("/api/sync/trigger", { method: "POST" });
      // 207 = some sources failed but others succeeded, still worth a refresh.
      if (!res.ok && res.status !== 207) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
      router.refresh();
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={pending}
      title={failed ? "Falha ao sincronizar — tente novamente" : "Sincronizar agora"}
      className={
        "flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 " +
        (failed
          ? "bg-status-critical/15 text-status-critical-light hover:bg-status-critical/25"
          : "bg-white text-ink-strong hover:bg-white/85")
      }
    >
      <RefreshIcon spinning={pending} />
      {pending ? "Sincronizando" : failed ? "Tentar de novo" : "Atualizar"}
    </button>
  );
}
