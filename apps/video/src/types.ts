/**
 * Dados de um vídeo, já prontos a desenhar. São gerados por scripts/make.ts a partir de
 * duas fontes: os factos oficiais (API do estadodalei.pt) e o texto explicativo
 * (roteiro revisto ou explicação revista da iniciativa).
 */
import type { InitiativeStage, InitiativeStatus } from "@estadodalei/shared";

/** Palavra dita na narração, em segundos desde o início do áudio da cena. */
export type Word = { text: string; start: number; end: number };

/** Abertura: a pergunta ou a frase que prende a atenção. `**assim**` destaca palavras. */
export type HookScene = {
  kind: "hook";
  headline: string;
  /** Frase que entra quando a narração diz `punchAt`. */
  punch: string | null;
  punchAt: string | null;
};

/** O que os autores propuseram; o texto é riscado e entra `twist` quando a narração diz `twistAt`. */
export type ProposalScene = {
  kind: "proposal";
  title: string;
  text: string;
  authors: string[];
  meta: string;
  twist: string | null;
  twistAt: string | null;
};

/** Uma mudança concreta que a lei faz. */
export type PointScene = { kind: "point"; index: number; total: number; title: string; text: string; ref: string | null };

/** Antes e depois (a partir de `explanation.beforeAfter`). */
export type CompareScene = { kind: "compare"; index: number; total: number; topic: string; before: string; after: string };

/** A votação decisiva, tal como a AR a publicou. */
export type VoteScene = {
  kind: "vote";
  phase: string;
  date: string | null;
  approved: boolean;
  unanimous: boolean;
  inFavour: string[];
  against: string[];
  abstention: string[];
  /** Como cada partido é dito na narração (para o símbolo aparecer quando é nomeado). */
  spoken: Record<string, string>;
  /** Título grande, quando a votação não foi sobre a iniciativa (ex.: "Admitido"). Por omissão "Aprovada"/"Chumbada". */
  headline?: string;
  /** Linha por baixo do título, quando substitui a automática (ex.: "Recurso de admissibilidade aprovado a …"). */
  context?: string;
  /** Cor do título: neutra quando o resultado não é da iniciativa. */
  tone?: "neutral";
};

/** Em que fase está a lei. */
export type StatusScene = {
  kind: "status";
  stage: InitiativeStage;
  status: InitiativeStatus;
  /** Último passo e data, ex.: "Envio para promulgação · 10 de dezembro de 2026". */
  detail: string | null;
  note: string | null;
};

/** Fecho: o endereço do site, uma frase, o convite para seguir e a fonte. */
export type CtaScene = { kind: "cta"; tagline: string; action: string; footer: string };

/** Autarquias: o concelho e o ato publicado no Diário da República. */
export type MunicipioScene = { kind: "municipio"; place: string; label: string; text: string };

/** Autarquias: prazo para participar e como enviar sugestões. */
export type PrazoScene = { kind: "prazo"; until: string; note: string; how: string };

// --- Cenas do vídeo de apresentação (scripts/apresentacao.ts) ------------------------------

/** Um número grande que conta até ao total, e linhas que aparecem quando a narração diz `at`. */
export type NumbersScene = {
  kind: "numbers";
  total: number;
  label: string;
  rows: { value: number; label: string; color: "green" | "red" | "white"; at: string | null }[];
};

/** O percurso de uma lei: as fases acendem-se entre as palavras `from` e `to` da narração. */
export type JourneyScene = { kind: "journey"; headline: string; from: string | null; to: string | null };

/** Captura do site (relativa a public/), com o tamanho em píxeis. */
export type SiteShot = { image: string; width: number; height: number; at: string | null };

/** Imagens do site num cartão; cada uma entra quando a narração diz `at`. */
export type SiteScene = { kind: "site"; headline: string; shots: SiteShot[] };

/** Título e frases curtas, uma a uma. `**assim**` destaca palavras. */
export type ListScene = { kind: "list"; headline: string; items: { text: string; at: string | null }[] };

/** O endereço do código, escrito letra a letra a partir de `typeAt`, e uma frase a partir de `textAt`. */
export type RepoScene = { kind: "repo"; headline: string; url: string; text: string; typeAt: string | null; textAt: string | null };

export type SceneContent =
  | HookScene
  | ProposalScene
  | PointScene
  | CompareScene
  | VoteScene
  | StatusScene
  | CtaScene
  | MunicipioScene
  | PrazoScene
  | NumbersScene
  | JourneyScene
  | SiteScene
  | ListScene
  | RepoScene;

/** Cena antes da narração (como sai do roteiro). */
export type Draft = SceneContent & { say: string };

export type Scene = SceneContent & {
  /** Texto da narração. */
  say: string;
  /** Áudio da narração, relativo a public/. */
  audio: string;
  /** Duração da cena (inclui a pausa no fim). */
  frames: number;
  words: Word[];
};

export type VideoData = {
  id: string;
  code: string;
  title: string;
  /** Documento oficial em que o texto se baseia. */
  source: string;
  /** lei = azul do site; autarquia = verde-água; chumbada = vinho. Por omissão, lei. */
  theme?: "lei" | "autarquia" | "chumbada";
  scenes: Scene[];
};

export type LeiProps = {
  /** Id da iniciativa na AR (ex.: "356420"); os dados vêm de public/leis/<id>/video.json. */
  id: string;
  /** Capa do Reel: sem legendas nem barra de progresso. */
  cover?: boolean;
  data?: VideoData;
};
