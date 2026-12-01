import type { FunnelData } from "@/lib/metrics/funnel";
import { panelClass, panelStyle } from "@/lib/glass-panel";
import { IconUsers, IconCalendarCheck, IconCheckCircle, IconFlag } from "@/components/kpi-icons";

const STAGE_ICON = [IconUsers, IconCalendarCheck, IconCheckCircle, IconFlag];

// Curved blocks — real <path> geometry (not a clip-path trapezoid), each
// narrower than the last, ported 1:1 from the reference design. viewBox
// (see below, "18 15 344 455") is cropped tight around just the funnel
// artwork so it lines up flush with the title above it instead of sitting
// behind a big empty margin; the labels that used to live at x>400 in the
// reference are rendered as HTML instead so they can use the app's own
// icon set.
const STAGE_PATH = [
  "M 42 82 Q 190 55 338 82 L 315 158 Q 190 178 65 158 Z",
  "M 64 180 Q 190 160 316 180 L 295 247 Q 190 264 85 247 Z",
  "M 86 267 Q 190 250 294 267 L 275 328 Q 190 343 105 328 Z",
  "M 108 347 Q 190 334 272 347 L 257 408 Q 190 421 123 408 Z",
];
const STAGE_RIM = [
  "M 42 82 Q 190 55 338 82",
  "M 64 180 Q 190 160 316 180",
  "M 86 267 Q 190 250 294 267",
  "M 108 347 Q 190 334 272 347",
];
const STAGE_TEXT_Y = [127, 222, 307, 389];
// Rampa ordinal do funil (globals.css), clara -> escura: a etapa mais larga
// é a mais clara, e o texto dela é escuro para fechar o contraste.
const STAGE_FILL = ["var(--color-funnel-1)", "var(--color-funnel-2)", "var(--color-funnel-3)", "var(--color-funnel-4)"];
// Same y-coordinates as each block's connector dot in the reference,
// converted to a % of the cropped viewBox's visible range so the HTML
// label row lines up with its block exactly regardless of how big the
// card actually renders.
const VIEWBOX_Y0 = 35;
const VIEWBOX_HEIGHT = 435;
const STAGE_LABEL_TOP_PCT = [111, 208, 293, 374].map((y) => ((y - VIEWBOX_Y0) / VIEWBOX_HEIGHT) * 100);

function FunnelIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 5h16l-6 7.5V19l-4 2v-8.5L4 5Z" />
    </svg>
  );
}

// Static ids — fine since this chart only ever renders once per page (SVG
// defs are global to the document by id, so a second instance on the same
// page would need these namespaced, but there isn't one).
const gid = (name: string) => `funnel-${name}`;

export function FunnelChart({ data }: { data: FunnelData }) {
  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden ${panelClass("dark")}`}
      style={{ ...panelStyle("dark"), containerType: "inline-size" }}
    >
      <div className="relative mb-5 flex flex-wrap items-center justify-between gap-2">
        {/* cqw (this card's own width) instead of a flat px size — grows on
            a wide TV layout, doesn't move at normal desktop widths */}
        <h3 className="flex items-center gap-2.5 text-[clamp(15px,2.8cqw,19px)] font-medium text-primary">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.05] text-secondary">
            <FunnelIcon />
          </span>
          Funil de conversão
        </h3>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-light/15 px-3 py-1 text-[clamp(11px,2cqw,13px)] text-secondary">
          <span className="font-medium tabular-nums text-accent-pale">{data.totalConversionPct.toFixed(1)}%</span> conversão total
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-stretch gap-6">
        <svg
          viewBox="28 35 324 435"
          className="h-auto shrink-0"
          style={{ width: "min(340px, 48%)" }}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Funil de conversão"
        >
          <defs>
            {/* Listras finas por cima da cor chapada — a mesma textura das
                barras de progresso, para o funil ler como dado, não enfeite. */}
            <pattern id={gid("stripes")} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="7" fill="#ffffff" opacity="0.16" />
            </pattern>
          </defs>

          {data.stages.map((stage, i) => (
            <g key={stage.key}>
              <path d={STAGE_PATH[i]} fill={STAGE_FILL[i]} />
              <path d={STAGE_PATH[i]} fill={`url(#${gid("stripes")})`} />
              <path d={STAGE_RIM[i]} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeLinecap="round" />
              <text
                x="190"
                y={STAGE_TEXT_Y[i]}
                textAnchor="middle"
                fill={i === 0 ? "#050810" : "#ffffff"}
                fontSize="30"
                fontWeight="600"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {stage.value.toLocaleString("pt-BR")}
              </text>
            </g>
          ))}
        </svg>

        <div className="relative min-w-0 flex-1">
          {data.stages.map((stage, i) => {
            const Icon = STAGE_ICON[i];
            return (
              <div
                key={stage.key}
                className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2.5"
                style={{ top: `${STAGE_LABEL_TOP_PCT[i]}%` }}
              >
                <span className="h-px w-5 shrink-0 bg-white/10" aria-hidden />
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.05]">
                  <Icon className="h-4 w-4 text-secondary" />
                </span>
                <div className="min-w-0">
                  {stage.conversionFromPrevious !== null ? (
                    <>
                      <p className="text-[clamp(13px,2.6cqw,18px)] font-medium leading-tight tabular-nums text-accent-pale">
                        {stage.conversionFromPrevious.toFixed(1)}%
                      </p>
                      <p className="truncate text-[clamp(11px,2.2cqw,15px)] text-secondary">
                        {stage.label}
                      </p>
                      {stage.nextMilestone && (
                        <p className="truncate text-[clamp(10px,1.6cqw,12px)] leading-tight text-muted">
                          faltam {stage.nextMilestone.needed} p/ {stage.nextMilestone.targetPct}%
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="truncate text-[clamp(13px,2.6cqw,18px)] font-medium text-primary">
                      {stage.label}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
