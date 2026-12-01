import { monthKeyOf } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatSyncError, logSyncError, logSyncStart, logSyncSuccess, markAutoSuccess } from "@/lib/sync/log";
import { syncMetaAdsAccount, syncMetaAdsCreative } from "@/lib/sync/meta-ads";
import { syncCrmLeads } from "@/lib/sync/crm";
import { LIVE_CHANNEL, LIVE_EVENT } from "@/lib/sync/live";
import type { SyncSource, TriggeredBy } from "@/lib/types/database.types";

// Mês atual + 2 anteriores — cobre atualizações de atribuição tardia do
// Meta Ads. Histórico mais antigo é populado uma única vez pelo
// scripts/backfill-meta-ads.ts, não pela rotina diária.
const META_SYNC_TRAILING_MONTHS = 3;

function trailingMonthKeys(count: number, from = new Date()): string[] {
  const keys: string[] = [];
  let y = from.getFullYear();
  let m = from.getMonth() + 1;
  for (let i = 0; i < count; i++) {
    keys.push(monthKeyOf(y, m));
    m--;
    if (m < 1) {
      m = 12;
      y--;
    }
  }
  return keys.reverse();
}

export interface SyncResult {
  source: SyncSource;
  ok: boolean;
  rows?: number;
  /** A rodada mudou alguma coisa no banco? É o que decide se as telas recarregam. */
  changed?: boolean;
  /** Pulada pela trava da sincronização automática (outra rodada recente). */
  skipped?: boolean;
  error?: string;
}

interface SyncTask {
  source: SyncSource;
  run: () => Promise<{ rows: number; changed: boolean }>;
}

function allTasks(): SyncTask[] {
  const monthKeys = trailingMonthKeys(META_SYNC_TRAILING_MONTHS);
  return [
    {
      source: "crm",
      run: async () => {
        const r = await syncCrmLeads();
        const touched = r.written + r.deleted;
        return { rows: touched, changed: touched > 0 };
      },
    },
    // O Meta não tem escrita por diferença (são poucas linhas por mês), então
    // toda rodada dele conta como mudança.
    { source: "meta_ads_account", run: async () => ({ rows: await syncMetaAdsAccount(monthKeys), changed: true }) },
    { source: "meta_ads_creative", run: async () => ({ rows: await syncMetaAdsCreative(monthKeys), changed: true }) },
  ];
}

// ---------------------------------------------------------------------------
// Aviso em tempo real
//
// Toda rodada que mudou algo manda um broadcast pelo Realtime do Supabase, e
// cada dashboard aberto (components/live-refresh.tsx) recarrega os dados na
// hora — inclusive quem não disparou a rodada.
//
// Broadcast, e não postgres_changes: este último exigiria pôr `leads` na
// publication do Realtime, e cada sincronização com N linhas alteradas
// viraria N mensagens por tela. Aqui é uma mensagem só, sem dado nenhum
// dentro — ela só diz "recarregue". Quem recarrega lê pelo caminho de
// sempre, com a sessão e o RLS de sempre.
//
// Falhar aqui nunca derruba a sync: o dado já está gravado, e a tela que
// pediu a rodada recarrega sozinha quando a resposta volta.
// ---------------------------------------------------------------------------
async function announceChange(results: SyncResult[]) {
  if (!results.some((r) => r.ok && r.changed)) return;
  try {
    const supabase = createAdminClient();
    const channel = supabase.channel(LIVE_CHANNEL);
    try {
      await channel.httpSend(LIVE_EVENT, { at: new Date().toISOString() });
    } finally {
      await supabase.removeChannel(channel);
    }
  } catch {
    // ver acima — o aviso é bônus, não parte da sincronização
  }
}

// Orchestrates the sync sources independently: a failure in one (say, the
// Meta Ads token expired) is logged and surfaced in sync_state, but never
// blocks the others and never touches previously-synced rows in that table.
//
// Run concurrently (not one after another) — the Monday board fetch alone
// (7000+ items, paged 500 at a time) was already taking 43-63s on its own
// depending on Monday's API latency, and running it sequentially before the
// Meta Ads calls pushed some manual triggers right past the route's serverless
// timeout, killing the sync mid-upsert. Running all in parallel means the
// total wall-clock time is roughly the SLOWEST source, not the sum of all.
//
// O Monday PAROU de entrar aqui em 04/09/2026: o time passou a operar só o
// CRM a partir de CRM_SOLO_DESDE (lib/constants.ts), então sincronizar o
// board diariamente só reimportaria uma cópia parada que ninguém mais
// edita. As linhas `source = 'monday'` já gravadas continuam intactas —
// `leads_effective` (0005_board_vence.sql) segue valendo para qualquer
// leitura com data até BOARD_ATE, ver lib/data/leads.ts.
export async function runFullSync(opts: {
  triggeredBy: TriggeredBy;
  triggeredByUser?: string;
}): Promise<SyncResult[]> {
  const results = await Promise.all(
    allTasks().map(async (task): Promise<SyncResult> => {
      // runId itself can fail to obtain (e.g. admin client misconfigured) —
      // guard the logSyncError call below so that failure doesn't also throw
      // and take down the whole Promise.all with an unhandled rejection.
      let runId: string | undefined;
      try {
        runId = await logSyncStart(task.source, opts.triggeredBy, opts.triggeredByUser);
        const { rows, changed } = await task.run();
        await logSyncSuccess(runId, task.source, rows);
        return { source: task.source, ok: true, rows, changed };
      } catch (err) {
        if (runId) await logSyncError(runId, task.source, err);
        return { source: task.source, ok: false, error: formatSyncError(err) };
      }
    })
  );
  await announceChange(results);
  return results;
}

// ---------------------------------------------------------------------------
// Sincronização automática
//
// Cada dashboard aberto chama /api/sync/auto a cada minuto. Com três telas
// abertas seriam três rodadas por minuto, então cada fonte tem um intervalo
// mínimo e uma TRAVA no banco: a rodada só acontece se conseguir "pegar" a
// fonte num UPDATE condicional em sync_state (ver claimSource). Duas telas
// pedindo no mesmo segundo -> o Postgres deixa só uma passar.
//
// O Meta Ads anda devagar (gasto de anúncio não muda de minuto em minuto) e
// a Graph API tem limite de chamadas, então o intervalo dele é bem maior.
//
// Rodada automática NÃO grava em sync_runs quando dá certo — uma linha por
// minuto por fonte enterraria o histórico das rodadas manuais e do cron.
// Ela atualiza sync_state (é dele que sai o "sincronizado há X" do topo) e,
// se falhar, registra a falha em sync_runs como qualquer outra.
// ---------------------------------------------------------------------------
const AUTO_INTERVAL_MS: Record<SyncSource, number> = {
  crm: 60_000,
  meta_ads_account: 15 * 60_000,
  meta_ads_creative: 15 * 60_000,
  monday: Number.POSITIVE_INFINITY,
};

/**
 * Tenta reservar a fonte para uma rodada automática. Devolve true se esta
 * chamada ganhou a vez.
 *
 * `updated_at` de sync_state vira a marca de "última tentativa": o UPDATE só
 * acerta a linha se a marca for mais velha que o intervalo, e já a empurra
 * para agora — quem chegar depois, no mesmo instante, não acha mais linha
 * para atualizar. Rodada manual e cron também empurram essa marca (ver
 * lib/sync/log.ts), então a automática não repete logo em seguida.
 */
async function claimSource(source: SyncSource, intervalMs: number): Promise<boolean> {
  const supabase = createAdminClient();
  const now = new Date();
  const threshold = new Date(now.getTime() - intervalMs).toISOString();
  const { data, error } = await supabase
    .from("sync_state")
    .update({ updated_at: now.toISOString() })
    .eq("source", source)
    .lt("updated_at", threshold)
    .select("source");
  if (error) throw error;
  if (data && data.length > 0) return true;

  // Fonte que nunca sincronizou não tem linha em sync_state; a primeira
  // rodada cria a linha. Se ela já existe (só estava recente), não é a vez
  // desta chamada. O insert concorrente perde na chave primária.
  const { data: existing, error: readError } = await supabase
    .from("sync_state")
    .select("source")
    .eq("source", source)
    .maybeSingle();
  if (readError) throw readError;
  if (existing) return false;
  const { error: insertError } = await supabase.from("sync_state").insert({ source, updated_at: now.toISOString() });
  return !insertError;
}

export async function runAutoSync(): Promise<SyncResult[]> {
  const results = await Promise.all(
    allTasks().map(async (task): Promise<SyncResult> => {
      try {
        if (!(await claimSource(task.source, AUTO_INTERVAL_MS[task.source]))) {
          return { source: task.source, ok: true, skipped: true };
        }
        const { rows, changed } = await task.run();
        await markAutoSuccess(task.source);
        return { source: task.source, ok: true, rows, changed };
      } catch (err) {
        // Mesmo caminho de erro das outras rodadas: sync_runs + sync_state,
        // e o aviso de "última sincronização falhou" aparece no topo.
        try {
          const runId = await logSyncStart(task.source, "cron");
          await logSyncError(runId, task.source, err);
        } catch {
          // sem como registrar — a resposta abaixo ainda leva o erro
        }
        return { source: task.source, ok: false, error: formatSyncError(err) };
      }
    })
  );
  await announceChange(results);
  return results;
}
