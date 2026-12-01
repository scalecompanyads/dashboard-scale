// Tokens visuais dos controles de filtro (selects, inputs de data, pills de
// aba). Mesma ideia de lib/table-styles.ts: as classes nasceram duplicadas
// entre month-year-select e date-range-select, e o terceiro filtro da página
// seria a terceira cópia — que é quando um ajuste de borda passa a precisar
// ser feito em três lugares e infalivelmente esquece um.

// O `<select>` tem DUAS superfícies, e só uma delas o CSS da página alcança.
//
// A caixa fechada aceita as classes normalmente. A lista que abre é desenhada
// pelo sistema operacional, e ela ignora `bg-black/20` — cor semitransparente
// não serve para um popup nativo, então o Windows cai no branco padrão e
// pinta por cima o `text-primary` (quase branco) da caixa: branco no branco,
// sem contraste nenhum.
//
// São duas correções, e as duas são necessárias:
//
//   [color-scheme:dark]  diz ao SO para desenhar o widget inteiro no tema
//                        escuro — é o que o dateInputClass já fazia, e o que
//                        faltava aqui.
//   [&_option] / [&_optgroup]  dão à lista uma cor OPACA. Sem isso, alguns
//                        navegadores ainda desenham o popup claro mesmo com
//                        color-scheme, e a opção selecionada some.
//
// bg-bg-secondary (#101317) em vez do preto puro do canvas: a lista precisa
// se destacar da página que está atrás dela.
// `bg-black/20` sobre o canvas preto é preto: quem desenhava o controle era
// só a borda de 1px. Fundo OPACO (#101317, o segundo tom de preto da marca)
// mais borda mais forte: o campo passa a se ler como campo, sem clarear a
// página.
export const controlClass =
  "cursor-pointer appearance-none rounded-full border border-white/[0.08] bg-bg-secondary py-2 pl-4 pr-9 text-[13px] font-medium text-primary outline-none transition-colors duration-200 hover:border-white/20 focus:border-accent-light [color-scheme:dark] [&_optgroup]:bg-bg-secondary [&_optgroup]:font-medium [&_optgroup]:text-muted [&_option]:bg-bg-secondary [&_option]:font-normal [&_option]:text-primary";

export const dateInputClass =
  "cursor-pointer rounded-full border border-white/[0.08] bg-bg-secondary px-4 py-2 text-[13px] font-medium text-primary outline-none transition-colors duration-200 hover:border-white/20 focus:border-accent-light [color-scheme:dark]";

export const chevronBg =
  "url(\"data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e\")";

/** A seta do `<select>`: `appearance-none` mata a nativa, esta a devolve. */
export const chevronStyle = {
  backgroundImage: chevronBg,
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 12px center",
  backgroundSize: "14px",
} as const;

/** Trilho das pills de aba (Fechamentos, Visão). A aba ativa é branca com
 * texto escuro, igual à navegação do topo: o azul fica para o dado. */
export const tabTrackClass = "flex items-center gap-1 rounded-full border border-white/[0.06] bg-bg-secondary p-1";

export function tabClass(active: boolean) {
  return (
    "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 " +
    (active ? "bg-white text-ink-strong" : "text-secondary hover:bg-white/[0.06] hover:text-primary")
  );
}

/** O rótulo que nomeia cada grupo de filtro ("Fechamentos", "Visão"). */
export const filterKickerClass = "text-[13px] font-medium text-muted";
