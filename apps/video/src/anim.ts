import type { CSSProperties } from "react";
import { Easing, interpolate, spring } from "remotion";
import type { Word } from "./types";

/** Entrada com ressalto (0 → 1). Antes de `delay` vale 0. */
export const pop = (frame: number, fps: number, delay = 0) =>
  spring({ frame: frame - delay, fps, config: { damping: 13, stiffness: 170, mass: 0.9 } });

/** Entrada suave (0 → 1) em `duration` frames. */
export const ease = (frame: number, delay = 0, duration = 14) =>
  interpolate(frame - delay, [0, duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

/** Aparece a subir. */
export const rise = (p: number, distance = 40): CSSProperties => ({
  opacity: p,
  transform: `translateY(${(1 - p) * distance}px)`,
});

/** Palavra sem acentos, pontuação nem maiúsculas, para comparar texto com a narração. */
export const normWord = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();

/**
 * Índice da palavra em que a narração começa a dizer `match` (uma ou mais palavras), a partir de `from`.
 * A voz junta às vezes várias palavras numa só ("144 foram"): procura também dentro delas.
 */
export function findWord(words: Word[], match: string, from = 0): number {
  const target = match.split(/\s+/).map(normWord).filter(Boolean);
  if (target.length === 0) return -1;
  const flat = words.flatMap((w, i) => (i < from ? [] : w.text.split(/\s+/).map((t) => ({ t: normWord(t), i })).filter((x) => x.t)));
  for (let k = 0; k < flat.length; k++) {
    if (target.every((t, j) => flat[k + j]?.t === t)) return flat[k]!.i;
  }
  return -1;
}

/** Frame da cena em que a narração diz `match`; `fallback` se não o disser. */
export function frameAt(words: Word[], match: string | null, fps: number, fallback: number): number {
  if (!match) return fallback;
  const i = findWord(words, match);
  const w = words[i];
  return w ? Math.round(w.start * fps) : fallback;
}
