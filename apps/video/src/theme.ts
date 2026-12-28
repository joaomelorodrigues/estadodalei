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

/** Paleta dos vídeos. Aprovadas: azul do site. Autarquias: verde-água. Chumbadas: vinho. */
export type VideoThemeName = "lei" | "autarquia" | "chumbada";

export type Palette = {
  bg: string;
  glow: string;
  accent: string;
  accentLight: string;
  card: string;
};

export const PALETTES: Record<VideoThemeName, Palette> = {
  lei: { bg: C.navy, glow: "19,91,255", accent: C.blue, accentLight: C.blueLight, card: C.navyCard },
  autarquia: { bg: "#0B3D38", glow: "20,184,166", accent: "#14B8A6", accentLight: "#5EEAD4", card: "#115E59" },
  chumbada: { bg: "#3A1520", glow: "190,48,72", accent: "#E11D48", accentLight: "#FDA4AF", card: "#5C1A2A" },
};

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
