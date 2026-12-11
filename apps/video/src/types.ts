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

export type CtaScene = { kind: "cta"; tagline: string };

export type SceneContent = HookScene | ProposalScene | PointScene | CompareScene | VoteScene | StatusScene | CtaScene;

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
  scenes: Scene[];
};

export type LeiProps = {
  /** Id da iniciativa na AR (ex.: "356420"); os dados vêm de public/leis/<id>/video.json. */
  id: string;
  /** Capa do Reel: sem legendas nem barra de progresso. */
  cover?: boolean;
  data?: VideoData;
};
