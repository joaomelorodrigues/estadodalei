/** Formato Reels / TikTok / Shorts. */
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;

/** Duração da transição entre cenas (frames). As cenas acabam com silêncio mais longo do que isto. */
export const TRANSITION_FRAMES = 10;

/** Cores do site (apps/site/src/styles/global.css). */
export const C = {
  navy: "#0A1D56",
  navyDeep: "#061238",
  navyCard: "#13296E",
  blue: "#135BFF",
  blueLight: "#9DB8FF",
  ice: "#F4F7FE",
  white: "#FFFFFF",
  muted: "#4C5D85",
  green: "#16A34A",
  red: "#DC2626",
  amber: "#F59E0B",
  grey: "#94A3B8",
} as const;

export const FONT_DISPLAY = "'Red Hat Display', 'Figtree', sans-serif";
export const FONT_BODY = "'Figtree', sans-serif";

/**
 * Zonas do ecrã. No Instagram, o topo e o fundo ficam tapados pela interface
 * (nome da conta, legenda, botões), por isso o conteúdo fica no meio.
 */
export const LAYOUT = {
  padX: 72,
  contentTop: 290,
  contentBottom: 1290,
  captionTop: 1340,
} as const;
