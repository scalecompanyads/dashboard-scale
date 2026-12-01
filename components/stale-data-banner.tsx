import { isStale, timeAgo } from "@/lib/format";

const STALE_THRESHOLD_HOURS = 26; // daily cron (24h) + margin

export function StaleDataBanner({
  lastSuccessAt,
  hasError,
  errorMessage,
}: {
  lastSuccessAt: string | null;
  hasError: boolean;
  errorMessage: string | null;
}) {
  const staleByAge = isStale(lastSuccessAt, STALE_THRESHOLD_HOURS);

  if (!hasError && !staleByAge) return null;

  return (
    <div className="flex items-start gap-3 rounded-card bg-status-warning/[0.12] px-5 py-4">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-status-warning" aria-hidden>
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </svg>
      <div>
        <p className="text-[13px] font-medium text-status-warning">
          {hasError ? "Última sincronização falhou — mostrando os dados mais recentes disponíveis" : "Dados desatualizados"}
        </p>
        <p className="mt-0.5 text-[12px] text-status-warning/75">
          Última sincronização bem-sucedida: {timeAgo(lastSuccessAt)}.
          {errorMessage ? ` Erro: ${errorMessage}` : ""}
        </p>
      </div>
    </div>
  );
}
