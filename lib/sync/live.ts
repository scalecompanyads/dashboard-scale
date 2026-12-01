// Nome do canal de broadcast do Realtime que avisa "os dados mudaram".
// Fica num arquivo próprio, sem import nenhum, porque é lido dos DOIS lados:
// pelo servidor (lib/sync/index.ts, que publica) e pelo navegador
// (components/live-refresh.tsx, que escuta). Importar lib/sync/index.ts do
// navegador puxaria a sync inteira — e o cliente service-role — para o bundle.
export const LIVE_CHANNEL = "dashboard-sync";
export const LIVE_EVENT = "synced";

/** De quanto em quanto tempo cada dashboard aberto pede uma rodada automática. */
export const AUTO_SYNC_EVERY_MS = 60_000;
