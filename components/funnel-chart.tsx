import type { FunnelData } from "@/lib/metrics/funnel";
import { panelClass, panelStyle } from "@/lib/glass-panel";

// Funil de conversão em duas peças, desenhadas no mesmo SVG para ficarem
// sempre alinhadas em qualquer tamanho de card:
//
// 1. O FUNIL: quatro faixas de canto arredondado, cada uma com volume de
//    cilindro (borda esquerda escura, luz um pouco à esquerda do centro,
//    escurecendo até a borda direita). Dentro, a quantidade da etapa.
//
// 2. As FAIXAS DE RÓTULO, separadas do funil: cada uma tem a altura da sua
//    etapa, começa por dentro da ponta direita da faixa do funil e é quase
//    transparente ali, ganhando cor até a ponta direita. É essa sobreposição
//    que escurece a borda do funil e dá o efeito de dobra. Dentro: ícone,
//    nome da etapa e uma linha de apoio com a conversão.

const VIEW_W = 600;
const CX = 150; // centro do funil
const H = 72; // altura de cada faixa
const G = 8; // espaço entre faixas
const R = 12; // raio dos cantos
// Largura de cima e de baixo de cada faixa.
const W: [number, number][] = [
  [300, 252],
  [248, 202],
  [198, 154],
  [150, 118],
];
const VIEW_H = W.length * (H + G) - G;

// Volume de cada faixa: [borda esquerda, luz, meio, borda direita]. Do topo
// para a base, a faixa inteira fica um tom mais funda.
const BAND: [string, string, string, string][] = [
  ["#5274ea", "#8aa6fd", "#6a88f6", "#4560da"],
  ["#455de2", "#7b95fb", "#5a74f0", "#3a4fcf"],
  ["#3f50de", "#7f8ffb", "#5262ee", "#3140c2"],
  ["#2c34bd", "#7079f7", "#4c55ea", "#232a9e"],
];
// Cor da ponta direita de cada faixa de rótulo.
const STRIP = ["#4f68ef", "#4458e6", "#3a47da", "#3038c8"];

// Onde começa o conteúdo das faixas de rótulo: a uma distância fixa da faixa
// MAIS LARGA do funil, para nunca encostar nele.
const ICON_X = 332;
const LABEL_X = ICON_X + 32;

// Unidade de cada etapa, para a linha "de 12 leads".
const UNIT = ["leads", "agendadas", "realizadas", "fechamentos"];

// Ícones de traço fino, no mesmo grid de 24 e mesma espessura.
const ICON_PATHS = [
  // leads — pessoas
  <>
    <path d="M18 21a8 8 0 0 0-16 0" />
    <circle cx="10" cy="8" r="5" />
    <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />
  </>,
  // agendadas — calendário com relógio
  <>
    <path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" />
    <path d="M16 2v4M8 2v4M3 10h5" />
    <circle cx="16" cy="16" r="6" />
    <path d="M16 14v2.3l1.5 1.2" />
  </>,
  // realizadas — chamada de vídeo
  <>
    <path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.75-.43L16 10.5" />
    <rect x="2" y="6" width="14" height="12" rx="2" />
  </>,
  // fechamentos — dinheiro
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
    <path d="M12 18V6" />
  </>,
];

function FunnelIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 5h16l-6 7.5V19l-4 2v-8.5L4 5Z" />
    </svg>
  );
}

/** Trapézio de canto arredondado (cantos em curva quadrática de raio r). */
function roundTrap(points: [number, number][], r: number) {
  let d = "";
  for (let i = 0; i < 4; i++) {
    const p = points[i];
    const prev = points[(i + 3) % 4];
    const next = points[(i + 1) % 4];
    const v1 = [prev[0] - p[0], prev[1] - p[1]];
    const v2 = [next[0] - p[0], next[1] - p[1]];
    const l1 = Math.hypot(v1[0], v1[1]);
    const l2 = Math.hypot(v2[0], v2[1]);
    const a = [p[0] + (v1[0] / l1) * r, p[1] + (v1[1] / l1) * r];
    const b = [p[0] + (v2[0] / l2) * r, p[1] + (v2[1] / l2) * r];
    d += `${i === 0 ? "M" : " L"}${a[0]} ${a[1]} Q${p[0]} ${p[1]} ${b[0]} ${b[1]}`;
  }
  return `${d} Z`;
}

// Ids estáticos — o funil só aparece uma vez por página.
const gid = (name: string) => `funnel-${name}`;

export function FunnelChart({ data }: { data: FunnelData }) {
  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden ${panelClass("dark")}`}
      style={{ ...panelStyle("dark"), containerType: "inline-size" }}
    >
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display flex items-center gap-2 text-[clamp(15px,2.8cqw,19px)] font-bold text-primary">
          <FunnelIcon className="text-accent-light" />
          Funil de Conversão
        </h3>
        <div className="inline-flex items-center gap-1 rounded-full bg-accent-light/15 px-3 py-1 text-[clamp(11px,2cqw,14px)] text-secondary">
          <strong className="text-accent-pale">{data.totalConversionPct.toFixed(1)}%</strong> conversão total
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <svg
          viewBox={`0 -2 ${VIEW_W} ${VIEW_H + 4}`}
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Funil de conversão"
        >
          <defs>
            {BAND.map(([e1, hi, mid, e2], i) => (
              <linearGradient key={i} id={gid(`band-${i}`)} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor={e1} />
                <stop offset=".38" stopColor={hi} />
                <stop offset=".62" stopColor={mid} />
                <stop offset="1" stopColor={e2} />
              </linearGradient>
            ))}
            {STRIP.map((c, i) => (
              <linearGradient key={i} id={gid(`strip-${i}`)} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor={c} stopOpacity="0" />
                <stop offset=".3" stopColor={c} stopOpacity=".18" />
                <stop offset=".6" stopColor={c} stopOpacity=".6" />
                <stop offset="1" stopColor={c} stopOpacity=".95" />
              </linearGradient>
            ))}
          </defs>

          {/* 1. o funil */}
          {W.map(([top, bottom], i) => {
            const y = i * (H + G);
            const stage = data.stages[i];
            return (
              <g key={stage.key}>
                <path
                  d={roundTrap(
                    [
                      [CX - top / 2, y],
                      [CX + top / 2, y],
                      [CX + bottom / 2, y + H],
                      [CX - bottom / 2, y + H],
                    ],
                    R
                  )}
                  fill={`url(#${gid(`band-${i}`)})`}
                />
                <text
                  x={CX}
                  y={y + H / 2 + 8}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="26"
                  fontWeight="800"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {stage.value.toLocaleString("pt-BR")}
                </text>
              </g>
            );
          })}

          {/* 2. faixas de rótulo — por cima da ponta direita do funil */}
          {W.map(([top], i) => {
            const y = i * (H + G);
            const x = CX + top / 2 - 72;
            return <rect key={i} x={x} y={y} width={VIEW_W - x} height={H} rx="12" fill={`url(#${gid(`strip-${i}`)})`} />;
          })}

          {/* conteúdo das faixas de rótulo */}
          {data.stages.map((stage, i) => {
            const cy = i * (H + G) + H / 2;
            const prev = i > 0 ? data.stages[i - 1] : null;
            const note = stage.nextMilestone
              ? `faltam ${stage.nextMilestone.needed} p/ ${stage.nextMilestone.targetPct}%`
              : null;
            const sub = prev ? `de ${prev.value.toLocaleString("pt-BR")} ${UNIT[i - 1]}` : "base do funil";
            const pct = stage.conversionFromPrevious === null ? null : `${stage.conversionFromPrevious.toFixed(1)}%`;
            // A pílula do "faltam" começa logo depois do percentual.
            const noteX = LABEL_X + (pct ? pct.length * 7 + 8 : 0);
            return (
              <g key={stage.key}>
                <g
                  transform={`translate(${ICON_X} ${cy - 11}) scale(.92)`}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity=".9"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {ICON_PATHS[i]}
                </g>
                <text x={LABEL_X} y={cy - 3} fill="#ffffff" fontSize="15" fontWeight="700">
                  {stage.label}
                </text>
                {/* Linha de apoio: a conversão, discreta, antes da base ("116.7% ·
                    de 12 leads"). Quando falta algo para o próximo marco, a
                    pílula vermelha entra no lugar da base. */}
                <text x={LABEL_X} y={cy + 16} fontSize="11.5" fontWeight="500" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {pct && (
                    <tspan fill="#ffffff" fillOpacity=".85" fontWeight="700">
                      {pct}
                    </tspan>
                  )}
                  {!note && (
                    <tspan fill="#ffffff" fillOpacity=".55">
                      {pct ? `  ·  ${sub}` : sub}
                    </tspan>
                  )}
                </text>
                {note && (
                  <>
                    {/* Pílula vermelha suave: o que falta para o próximo marco. */}
                    <rect x={noteX} y={cy + 4} width={note.length * 6.1 + 14} height="17" rx="8.5" fill="#f0655f" fillOpacity=".22" />
                    <text x={noteX + 7} y={cy + 16.5} fill="#ffc4c0" fontSize="11" fontWeight="600">
                      {note}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
