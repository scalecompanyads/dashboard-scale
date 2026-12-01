import { createAdminClient } from "@/lib/supabase/admin";
import { createCrmClient, crmOrgId } from "@/lib/supabase/crm";
import { CRM_SOLO_DESDE, MONDAY_COL } from "@/lib/constants";
import type { LeadInsert } from "@/lib/types/database.types";

// Leitura completa do CRM a cada execução, igual à do board: um lead pode
// mudar de etapa, de dono ou de valor sem que nenhuma coluna de data se mexa,
// então não existe recorte "o que mudou desde X" que não perca linha. São
// ~7.800 leads e ~3.400 negócios — ordens de grandeza menores que os 7.000+
// itens paginados do Monday, que a mesma rotina já busca em 43-63s.
const PAGE_SIZE = 1000;
const UPSERT_CHUNK = 500;
// Passando disso, um único `.in()` monta uma URL que estoura o limite de
// cabeçalho (~16KB) e volta 400 — é o mesmo teto, pelo mesmo motivo, que o
// IN_CHUNK_SIZE do lib/data/leads.ts do CRM documenta.
const IN_CHUNK = 150;

// ---------------------------------------------------------------------------
// Formato das linhas lidas do CRM (projeto Supabase ovpsvndkugcqzunlndja).
// Declarado aqui, e não importado de lá, porque são dois repositórios
// separados — o que este arquivo precisa é este recorte, e só ele.
// ---------------------------------------------------------------------------
interface CrmLead {
  id: string;
  monday_item_id: number | null;
  nome: string;
  origem: string | null;
  direcao: string | null;
  criado_em: string | null;
  ultima_entrada_em: string;
  entradas: number;
  updated_at: string;
  owner_sdr_id: string | null;
  sdr_txt: string | null;
  closer_txt: string | null;
  funnel_stage_id: string | null;
}

interface CrmDeal {
  id: string;
  lead_id: string;
  closer_id: string | null;
  valor_bruto: number | null;
  modelo: string | null;
  data_agendamento: string | null;
  data_fechamento: string | null;
  updated_at: string;
  criado_em: string;
  status: string;
}

interface CrmMeeting {
  referencia_tipo: "lead" | "deal" | "client";
  referencia_id: string;
  data: string | null;
  responsavel_id: string | null;
  cancelada_em: string | null;
}

interface CrmUser {
  id: string;
  nome: string;
}

interface CrmFunnelStage {
  id: string;
  nome: string;
  system_key: string | null;
}

interface CrmAttribution {
  id: string;
  lead_id: string;
  utm_content: string | null;
  capturado_em: string;
}

interface CrmLeadOwner {
  lead_id: string;
  user_id: string;
  papel: "sdr" | "closer";
  ordem: number;
}

interface CrmRawMonday {
  id: string;
  raw_monday: { column_values?: { id: string; text: string | null }[] } | null;
}

// ---------------------------------------------------------------------------
// Etapa
// ---------------------------------------------------------------------------
// Traduzida pelo `system_key` da etapa, NUNCA pelo `nome`. São três motivos: o
// CRM deixa renomear etapa pela tela de Configurações, e aqui o dashboard
// compara `etapa` com string literal (ETAPA_REALIZADA, `.eq("etapa",
// "Fechado")`); as 10 etapas genéricas aposentadas em agosto continuam na
// tabela com nome de caixa diferente ("Follow up", "No show") e casariam com
// nada; e a equivalência abaixo é exatamente a que o próprio CRM usa em
// funnel_stage_id_for() (migration 20260825130000_monday_funnel_stages.sql).
//
// Etapa criada à mão no CRM não tem system_key e cai no fallback do nome —
// ela simplesmente não conta como reunião realizada nem como fechamento, que
// é o comportamento honesto: o dashboard não sabe o que ela significa.
const STAGE_KEY_TO_ETAPA: Record<string, string> = {
  monday_em_aberto: "Em Aberto",
  monday_agendadas: "Agendadas",
  monday_no_show: "No-Show",
  monday_follow_up: "Follow Up",
  monday_fechado: "Fechado",
  monday_contato_futuro: "Contato Futuro",
  monday_r1_realizada: "R1 Realizada",
  monday_r2_agendado: "R2 Agendado",
  monday_proposta_em_analise: "Proposta em Análise",
  monday_perdido_sdr: "Perdido SDR",
  monday_perdido_closer: "Perdido Closer",
  monday_desqualificado: "Desqualificado",
  // As genéricas, desativadas mas ainda referenciadas por linhas antigas.
  novo: "Em Aberto",
  em_atendimento: "Em Aberto",
  reuniao_agendada: "Agendadas",
  no_show: "No-Show",
  em_negociacao: "R1 Realizada",
  proposta_enviada: "Proposta em Análise",
  follow_up: "Follow Up",
  convertido: "R1 Realizada",
  fechado: "Fechado",
  perdido: "Perdido SDR",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// PostgREST corta a resposta em 1000 linhas; `range` é o que pagina isso.
// Erro do PostgREST é um objeto simples ({ message, details, hint, code });
// deixá-lo subir cru dá um "Bad Request" sem dizer QUAL leitura falhou.
function fail(what: string, error: unknown): Error {
  const detail = error && typeof error === "object" ? JSON.stringify(error) : String(error);
  return new Error(`Falha lendo ${what} do CRM: ${detail}`);
}

async function fetchAllRows<T>(
  what: string,
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw fail(what, error);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

// `criado_em` -> `dt_entrada`, e a coluna guarda DUAS coisas diferentes.
//
// Ela nasceu `date` ("Data de Entrada", vinda do board) e virou timestamptz
// em 07/08/2026 (migration 20260807185848 do CRM, para permitir a análise de
// horário de pico). O cast rodou com a sessão em UTC, então as ~7.700 linhas
// migradas ficaram todas em meia-noite UTC exata: elas são DIA DE CALENDÁRIO
// disfarçado de instante. As criadas depois, pelo CRM ou pelos webhooks do
// site, são instante de verdade (createLead grava new Date().toISOString()).
// Conferido contra o banco: 7.691 linhas em 00:00:00Z cravado, 75 com hora
// real, nenhuma no meio-termo.
//
// Tratar as duas igual quebra metade da base de um jeito ou de outro:
// deslocar -03:00 em cima do dia de calendário empurra os 7.691 migrados um
// dia para trás (e todo lead de dia 1º muda de mês); não deslocar joga o lead
// nativo das últimas 3h do dia — 21h em diante, horário de Brasília — para o
// dia seguinte, que é a armadilha que o lib/data/leads.ts do CRM documenta
// nos filtros de data.
//
// Então: meia-noite UTC cravada é dia de calendário, e sai como está. O resto
// é instante e vira o dia brasileiro correspondente (-03:00 fixo; o Brasil
// não tem horário de verão desde 2019).
const BRAZIL_OFFSET_MS = 3 * 60 * 60 * 1000;
const DIA_DE_CALENDARIO = /T00:00:00(\.0+)?(\+00:00|Z)$/;

function brazilDay(timestamp: string | null): string | null {
  if (!timestamp) return null;
  if (DIA_DE_CALENDARIO.test(timestamp)) return timestamp.slice(0, 10);
  const ms = new Date(timestamp).getTime();
  if (Number.isNaN(ms)) return null;
  return new Date(ms - BRAZIL_OFFSET_MS).toISOString().slice(0, 10);
}

function crmEntryDay(lead: Pick<CrmLead, "criado_em" | "ultima_entrada_em">): string | null {
  const firstEntry = brazilDay(lead.criado_em);
  const latestEntry = brazilDay(lead.ultima_entrada_em);
  // A coluna nova foi retropreenchida em massa durante agosto e não descreve
  // com fidelidade a entrada histórica anterior ao corte. Sua semântica passa
  // a valer junto com o CRM como fonte única, em setembro.
  return latestEntry && latestEntry >= CRM_SOLO_DESDE ? latestEntry : firstEntry;
}

function latest(...timestamps: (string | null | undefined)[]): string | null {
  const valid = timestamps.filter((t): t is string => !!t);
  return valid.length ? valid.reduce((a, b) => (a > b ? a : b)) : null;
}

// O negócio que representa o lead nesta linha. Escolha determinística: o que
// fechou vem primeiro, depois o MAIS ANTIGO — o mesmo que o CRM chama de "o
// negócio do lead" (`order by criado_em limit 1` nas RPCs de reunião e
// closer), e é nele que moram as reuniões. Nunca "o que a página devolveu
// antes".
function pickDeal(deals: CrmDeal[]): CrmDeal | undefined {
  if (deals.length <= 1) return deals[0];
  return [...deals].sort((a, b) => {
    const closed = Number(!!b.data_fechamento) - Number(!!a.data_fechamento);
    return closed !== 0 ? closed : a.criado_em.localeCompare(b.criado_em);
  })[0];
}

// Desde 25/09/2026 o CRM abre uma "nova venda" no MESMO lead quando o cliente
// fecha uma segunda empresa ou um segundo contrato (Daniel Figueiredo: SIMEÃO
// R$ 12.000 + Escolha Certa R$ 6.000, dois negócios fechados). Esta tabela é
// uma linha por lead, e com um negócio só por linha a segunda venda sumia do
// dash — ficava a que tivesse sido alterada por último. Cada negócio fechado
// além do escolhido por pickDeal vira uma linha própria, só de FECHAMENTO.
function vendasExtras(deals: CrmDeal[], escolhido: CrmDeal | undefined): CrmDeal[] {
  return deals.filter((d) => d !== escolhido && d.status === "fechado" && !!d.data_fechamento);
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

// Leitura + tradução, separada da escrita: é o que permite conferir o
// resultado ("os números batem com o board?") sem gravar nada — ver
// scripts/dry-run-crm.ts.
export async function buildCrmLeadRows(syncedAt: string): Promise<LeadInsert[]> {
  const crm = createCrmClient();
  const orgId = crmOrgId();

  const [leads, deals, stages, attributions, meetings, leadOwners] = await Promise.all([
    fetchAllRows<CrmLead>("leads", (from, to) =>
      crm
        .from("leads")
        .select(
          "id, monday_item_id, nome, origem, direcao, criado_em, ultima_entrada_em, entradas, updated_at, owner_sdr_id, sdr_txt, closer_txt, funnel_stage_id"
        )
        // A lixeira do CRM não é dado: lead excluído lá tem que sumir daqui
        // também. Para quem já tinha sido sincronizado antes de ir para a
        // lixeira, quem resolve é a limpeza no fim desta função.
        .is("deleted_at", null)
        .eq("org_id", orgId)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<CrmDeal>("deals", (from, to) =>
      crm
        .from("deals")
        .select("id, lead_id, closer_id, valor_bruto, modelo, data_agendamento, data_fechamento, updated_at, criado_em, status")
        .eq("org_id", orgId)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<CrmFunnelStage>("funnel_stages", (from, to) =>
      crm
        .from("funnel_stages")
        .select("id, nome, system_key")
        .eq("org_id", orgId)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<CrmAttribution>("lead_attribution", (from, to) =>
      crm
        .from("lead_attribution")
        .select("id, lead_id, utm_content, capturado_em")
        .eq("org_id", orgId)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    // A Agenda agora aceita referência direta ao lead, além do negócio.
    // Reunião cancelada é lixeira e reunião de acompanhamento não pertence ao
    // funil comercial. Para o histórico anterior à Agenda, o fallback continua
    // sendo deals.data_agendamento.
    fetchAllRows<CrmMeeting>("meetings", (from, to) =>
      crm
        .from("meetings")
        .select("referencia_tipo, referencia_id, data, responsavel_id, cancelada_em")
        .eq("org_id", orgId)
        .eq("tipo", "venda")
        .order("referencia_id", { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<CrmLeadOwner>("lead_owners", (from, to) =>
      crm
        .from("lead_owners")
        .select("lead_id, user_id, papel, ordem")
        .eq("org_id", orgId)
        .order("lead_id", { ascending: true })
        .order("papel", { ascending: true })
        .order("ordem", { ascending: true })
        .order("user_id", { ascending: true })
        .range(from, to)
    ),
  ]);

  // users é global no CRM e não possui org_id. A service role não pode ler o
  // diretório inteiro: buscamos apenas os UUIDs já referenciados por registros
  // da organização acima.
  const relevantUserIds = [
    ...leads.map((lead) => lead.owner_sdr_id),
    ...deals.map((deal) => deal.closer_id),
    ...meetings.filter((meeting) => !meeting.cancelada_em).map((meeting) => meeting.responsavel_id),
    ...leadOwners.map((owner) => owner.user_id),
  ].filter((id): id is string => !!id);
  const userIds = [...new Set(relevantUserIds)];
  const users: CrmUser[] = [];
  for (let i = 0; i < userIds.length; i += IN_CHUNK) {
    const { data, error } = await crm
      .from("users")
      .select("id, nome")
      .in("id", userIds.slice(i, i + IN_CHUNK));
    if (error) throw fail("users referenciados", error);
    users.push(...((data ?? []) as CrmUser[]));
  }

  const dealsByLead = new Map<string, CrmDeal[]>();
  const dealById = new Map<string, CrmDeal>();
  for (const deal of deals) {
    dealById.set(deal.id, deal);
    const list = dealsByLead.get(deal.lead_id);
    if (list) list.push(deal);
    else dealsByLead.set(deal.lead_id, [deal]);
  }

  const meetingByLead = new Map<
    string,
    { data: string; responsavelId: string | null; dealId: string | null }
  >();
  const leadIdsWithMeetingHistory = new Set<string>();
  for (const meeting of meetings) {
    const leadId =
      meeting.referencia_tipo === "lead"
        ? meeting.referencia_id
        : meeting.referencia_tipo === "deal"
          ? dealById.get(meeting.referencia_id)?.lead_id
          : undefined;
    if (!leadId) continue;
    leadIdsWithMeetingHistory.add(leadId);
    if (!meeting.data || meeting.cancelada_em) continue;
    const current = meetingByLead.get(leadId);
    // Várias rodadas (R1, R2…) no mesmo lead: vale a primeira, que é o que a
    // coluna histórica "Data Agendamento" representava.
    if (!current || meeting.data < current.data) {
      meetingByLead.set(leadId, {
        data: meeting.data,
        responsavelId: meeting.responsavel_id,
        dealId: meeting.referencia_tipo === "deal" ? meeting.referencia_id : null,
      });
    }
  }

  const userNameById = new Map(users.map((u) => [u.id, u.nome]));
  const ownerNamesByLead = new Map<string, { sdr: string[]; closer: string[] }>();
  for (const owner of leadOwners) {
    const name = userNameById.get(owner.user_id);
    if (!name || (owner.papel !== "sdr" && owner.papel !== "closer")) continue;
    const names = ownerNamesByLead.get(owner.lead_id) ?? { sdr: [], closer: [] };
    names[owner.papel].push(name);
    ownerNamesByLead.set(owner.lead_id, names);
  }
  const etapaByStageId = new Map(
    stages.map((s) => [s.id, (s.system_key && STAGE_KEY_TO_ETAPA[s.system_key]) || s.nome])
  );
  const attributionByLead = new Map<string, CrmAttribution>();
  for (const attribution of attributions) {
    const current = attributionByLead.get(attribution.lead_id);
    if (
      !current ||
      attribution.capturado_em > current.capturado_em ||
      (attribution.capturado_em === current.capturado_em && attribution.id > current.id)
    ) {
      attributionByLead.set(attribution.lead_id, attribution);
    }
  }

  // SDR/Closer que a migração do Monday não conseguiu virar FK nem preservar
  // nas novas colunas literais sdr_txt/closer_txt.
  //
  // resolveUserByName() (no repo do CRM) só casa nome que já existe em
  // public.users. Para linhas antigas que também não receberam sdr_txt ou
  // closer_txt, o texto original ainda existe dentro de raw_monday. Sem este
  // último resgate, o lead sairia do pódio sem que ninguém tivesse mexido nele.
  //
  // Busca dirigida: só os leads onde falta o nome, e não a base inteira
  // (`raw_monday` é o item cru do Monday, ~1,3 KB por linha — puxá-lo para as
  // ~7.800 linhas seria ~10 MB por sincronização).
  const needsRawMonday = leads
    .filter((lead) => {
      if (lead.monday_item_id === null) return false;
      const owners = ownerNamesByLead.get(lead.id);
      const deal = pickDeal(dealsByLead.get(lead.id) ?? []);
      const meeting = meetingByLead.get(lead.id);
      const hasSdr =
        !!owners?.sdr.length ||
        !!(lead.owner_sdr_id && userNameById.get(lead.owner_sdr_id)) ||
        !!lead.sdr_txt;
      const hasCloser =
        !!owners?.closer.length ||
        !!(deal?.closer_id && userNameById.get(deal.closer_id)) ||
        !!(meeting?.responsavelId && userNameById.get(meeting.responsavelId)) ||
        !!lead.closer_txt;
      return !hasSdr || (!!deal && !hasCloser);
    })
    .map((l) => l.id);

  const rawByLead = new Map<string, Map<string, string>>();
  for (let i = 0; i < needsRawMonday.length; i += IN_CHUNK) {
    const { data, error } = await crm
      .from("leads")
      .select("id, raw_monday")
      .eq("org_id", orgId)
      .in("id", needsRawMonday.slice(i, i + IN_CHUNK));
    if (error) throw fail("leads.raw_monday", error);
    for (const row of (data ?? []) as CrmRawMonday[]) {
      const columns = new Map<string, string>();
      for (const column of row.raw_monday?.column_values ?? []) {
        if (column.text && column.text.trim()) columns.set(column.id, column.text.trim());
      }
      rawByLead.set(row.id, columns);
    }
  }

  return leads.flatMap((lead): LeadInsert[] => {
    const dealsDoLead = dealsByLead.get(lead.id) ?? [];
    const deal = pickDeal(dealsDoLead);
    const meeting = meetingByLead.get(lead.id);
    const owners = ownerNamesByLead.get(lead.id);
    const raw = rawByLead.get(lead.id);
    const modelo = deal?.modelo === "TCV" || deal?.modelo === "MRR" ? deal.modelo : null;

    const principal: LeadInsert = {
      source: "crm",
      crm_lead_id: lead.id,
      crm_monday_item_id: lead.monday_item_id,
      // O que o CRM considera "última alteração deste lead": a linha do lead E
      // a do negócio, porque etapa, valor, closer e as duas datas vêm de lá —
      // editar só o valor do negócio não toca em leads.updated_at.
      source_updated_at: latest(lead.updated_at, deal?.updated_at),
      item_name: lead.nome ?? "",
      etapa: (lead.funnel_stage_id && etapaByStageId.get(lead.funnel_stage_id)) || null,
      modelo,
      mrr_value: deal?.valor_bruto ?? null,
      // O CRM passou a consolidar reentradas da mesma pessoa numa única linha:
      // criado_em é a primeira entrada e ultima_entrada_em é a entrada que o
      // quadro atual representa. Setembro precisa seguir a segunda.
      dt_entrada: crmEntryDay(lead),
      // No contrato atual, a data do negócio é a referência da R1. A tabela
      // meetings continua necessária para reuniões ligadas direto ao lead e
      // para saber que uma reunião foi cancelada. Quando as duas linhas do
      // mesmo negócio divergem, como no caso 31/08 x 01/09, vale o deal.
      dt_agenda:
        (meeting?.dealId === deal?.id && deal?.data_agendamento
          ? deal.data_agendamento
          : meeting?.data) ||
        (!leadIdsWithMeetingHistory.has(lead.id) ? deal?.data_agendamento : null) ||
        null,
      dt_fecha: deal?.data_fechamento ?? null,
      closer:
        owners?.closer.join(", ") ||
        (deal?.closer_id && userNameById.get(deal.closer_id)) ||
        (meeting?.responsavelId && userNameById.get(meeting.responsavelId)) ||
        lead.closer_txt ||
        raw?.get(MONDAY_COL.closer) ||
        null,
      sdr:
        owners?.sdr.join(", ") ||
        (lead.owner_sdr_id && userNameById.get(lead.owner_sdr_id)) ||
        lead.sdr_txt ||
        raw?.get(MONDAY_COL.sdr) ||
        null,
      origem: lead.origem,
      criativo: attributionByLead.get(lead.id)?.utm_content ?? null,
      direcao: lead.direcao,
      raw: {
        crm_lead_id: lead.id,
        crm_deal_id: deal?.id ?? null,
        crm_org_id: orgId,
        monday_item_id: lead.monday_item_id,
        entradas: lead.entradas,
      },
      created_at: syncedAt,
      updated_at: syncedAt,
    };

    // A venda extra é uma linha de FECHAMENTO e nada mais. `crm_lead_id` é o
    // id do NEGÓCIO (uuid, único, nunca colide com um lead) para o upsert ter
    // chave estável. Sem `dt_entrada` e sem `dt_agenda` de propósito: a
    // pessoa entrou e foi agendada uma vez só, e a linha principal já conta
    // isso — repetir as datas dobraria leads e reuniões. O preço é que ela
    // fica fora das abas "Leads do mês"/"Outros meses" (a coorte lê
    // dt_entrada) e aparece em "Todos". `crm_monday_item_id` nulo para
    // dropClosingsReopenedByCrm não casá-la com fechamento antigo do board.
    const extras = vendasExtras(dealsDoLead, deal).map(
      (extra): LeadInsert => ({
        ...principal,
        crm_lead_id: extra.id,
        crm_monday_item_id: null,
        source_updated_at: extra.updated_at,
        // O valor que getClosingsRawByDateRange filtra (`etapa = Fechado`).
        etapa: "Fechado",
        modelo: extra.modelo === "TCV" || extra.modelo === "MRR" ? extra.modelo : null,
        mrr_value: extra.valor_bruto ?? null,
        dt_entrada: null,
        dt_agenda: null,
        dt_fecha: extra.data_fechamento,
        closer: (extra.closer_id && userNameById.get(extra.closer_id)) || principal.closer,
        raw: { ...(principal.raw as Record<string, unknown>), crm_deal_id: extra.id, venda_extra: true },
      })
    );

    return [principal, ...extras];
  });
}

// ---------------------------------------------------------------------------
// Escrita por diferença
//
// A leitura continua completa (ver o topo do arquivo: não existe recorte "o
// que mudou desde X" confiável — `meetings` e `lead_owners` nem têm
// updated_at no CRM). O que deixou de ser completo é a ESCRITA: a rodada
// compara cada linha montada com a que já está aqui e só grava a que mudou.
//
// Foi o que permitiu a sincronização automática a cada minuto (lib/sync/
// index.ts, runAutoSync). Regravar ~8.000 linhas por minuto, com o
// dashboard aberto numa TV o dia todo, seriam milhões de UPDATEs inúteis por
// dia — e a tela recarregaria a cada minuto mesmo sem nada novo. Com a
// diferença, uma rodada sem novidade não escreve nada e não acorda ninguém.
//
// Se a comparação errar para o lado de "mudou" (algum formato que a
// normalização abaixo não cobre), o custo é só regravar aquela linha — o
// mesmo que acontecia antes em toda rodada. Nunca perde dado.
// ---------------------------------------------------------------------------

/** Colunas que a sync carimba sozinha — mudam toda rodada e não são dado. */
const IGNORED_ON_DIFF = new Set(["created_at", "updated_at", "row_id"]);
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T/;

function normalize(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  // "2026-11-30T12:00:00.123456+00:00" e "2026-11-30T12:00:00.123+00:00" são
  // o mesmo instante; comparar como texto daria diferença falsa.
  if (typeof value === "string" && ISO_TIMESTAMP.test(value)) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : ms;
  }
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === "object") {
    // jsonb volta com as chaves em outra ordem — ordena antes de comparar.
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(obj)
        .sort()
        .map((k) => [k, normalize(obj[k])])
    );
  }
  return value;
}

function sameRow(next: LeadInsert, current: Record<string, unknown>): boolean {
  for (const key of Object.keys(next)) {
    if (IGNORED_ON_DIFF.has(key)) continue;
    const a = normalize((next as Record<string, unknown>)[key]);
    const b = normalize(current[key]);
    if (JSON.stringify(a) !== JSON.stringify(b)) return false;
  }
  return true;
}

async function fetchCurrentCrmRows(): Promise<Map<string, Record<string, unknown>>> {
  const supabase = createAdminClient();
  const byKey = new Map<string, Record<string, unknown>>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("leads")
      .select("*")
      .eq("source", "crm")
      .order("row_id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const key = row.crm_lead_id;
      if (typeof key === "string") byKey.set(key, row);
    }
    if (!data || data.length < PAGE_SIZE) break;
  }
  return byKey;
}

export interface CrmSyncResult {
  /** Linhas montadas a partir do CRM nesta rodada. */
  read: number;
  /** Linhas gravadas (novas ou alteradas). */
  written: number;
  /** Linhas apagadas por terem sumido do CRM. */
  deleted: number;
}

export async function syncCrmLeads(): Promise<CrmSyncResult> {
  const syncedAt = new Date().toISOString();
  const [rows, current] = await Promise.all([buildCrmLeadRows(syncedAt), fetchCurrentCrmRows()]);
  const supabase = createAdminClient();

  const changed = rows.filter((row) => {
    const existing = row.crm_lead_id ? current.get(row.crm_lead_id) : undefined;
    return !existing || !sameRow(row, existing);
  });

  for (let i = 0; i < changed.length; i += UPSERT_CHUNK) {
    const chunk = changed.slice(i, i + UPSERT_CHUNK).map((row) => {
      // Linha que já existia mantém a data de criação; só a nova nasce agora.
      const existing = row.crm_lead_id ? current.get(row.crm_lead_id) : undefined;
      return existing?.created_at ? { ...row, created_at: existing.created_at as string } : row;
    });
    const { error } = await supabase.from("leads").upsert(chunk, { onConflict: "crm_lead_id" });
    if (error) throw error;
  }

  // Lead que foi para a lixeira do CRM (ou sumiu de vez) não veio na leitura
  // acima e sai daqui também. Antes isso era feito pelo carimbo `updated_at`
  // de cada rodada; com a escrita por diferença a linha intacta não é
  // recarimbada, então a remoção passa a ser por conjunto: o que está aqui e
  // não veio de lá.
  //
  // Só roda se a leitura trouxe alguma coisa. Um CRM que respondesse vazio por
  // erro de permissão apagaria todas as linhas dele em silêncio.
  let deleted = 0;
  if (rows.length > 0) {
    const keep = new Set(rows.map((r) => r.crm_lead_id).filter((k): k is string => !!k));
    const gone = [...current.keys()].filter((k) => !keep.has(k));
    for (let i = 0; i < gone.length; i += IN_CHUNK) {
      const { error } = await supabase
        .from("leads")
        .delete()
        .eq("source", "crm")
        .in("crm_lead_id", gone.slice(i, i + IN_CHUNK));
      if (error) throw error;
    }
    deleted = gone.length;
  }

  return { read: rows.length, written: changed.length, deleted };
}
