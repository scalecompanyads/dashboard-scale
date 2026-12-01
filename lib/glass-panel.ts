import type { CSSProperties } from "react";

export type PanelSurface = "dark" | "white" | "blue";

// Painéis do funil e dos pódios. Mesmas três superfícies de antes —
// grafite, branco e o azul da marca, que dão o ritmo "mesclado" daquela
// fileira — agora com o canto de 20px e sem sombra: no tema escuro a
// profundidade vem do degrau de cor.
export function panelClass(surface: PanelSurface): string {
  const base = "rounded-card border p-5";
  if (surface === "white") return `${base} border-black/5`;
  if (surface === "blue") return `${base} border-white/10`;
  return `${base} border-white/[0.06]`;
}

export function panelStyle(surface: PanelSurface): CSSProperties {
  if (surface === "white") return { backgroundColor: "#ffffff" };
  if (surface === "blue") return { backgroundImage: BLUE_SURFACE };
  return { backgroundColor: "var(--color-surface-solid)" };
}

/**
 * O azul de destaque. Um degradê só de tom, dentro do próprio azul da marca
 * (um pouco mais claro no canto de cima, um pouco mais fundo embaixo) — dá
 * volume ao card sem trazer outra cor.
 */
export const BLUE_SURFACE =
  "radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--color-accent-primary) 78%, white) 0%, transparent 55%), linear-gradient(160deg, var(--color-accent-primary) 0%, color-mix(in srgb, var(--color-accent-primary) 78%, black) 100%)";

// Back-compat named export for any lingering dark-surface-only consumer.
export const glassPanelClass = panelClass("dark");
export const glassPanelStyle = panelStyle("dark");
