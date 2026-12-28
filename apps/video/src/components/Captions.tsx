/**
 * Legendas palavra a palavra (a maioria vê os Reels sem som). Os tempos vêm da
 * própria voz sintetizada, por isso acompanham a narração ao frame.
 */
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { usePalette } from "../theme-context";
import { C, FONT_BODY, LAYOUT } from "../theme";
import type { Scene } from "../types";
import { marker } from "./ui";

type TimedWord = { text: string; from: number };
export type Chunk = { words: TimedWord[]; from: number; to: number };

const MAX_WORDS = 4;
const MAX_CHARS = 24;
/** Quanto tempo a última frase de uma cena fica no ecrã depois da última palavra. */
const HOLD_SECONDS = 0.6;

/** Junta as palavras de todas as cenas em blocos curtos, com tempos absolutos (frames). */
export function buildChunks(scenes: Scene[], starts: number[], fps: number): Chunk[] {
  const chunks: Chunk[] = [];
  scenes.forEach((scene, si) => {
    const offset = starts[si] ?? 0;
    const sceneEnd = offset + scene.frames;
    const sceneChunks: { words: (TimedWord & { end: number })[] }[] = [];
    let cur: (TimedWord & { end: number })[] = [];
    for (const w of scene.words) {
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
      const prev = cur[cur.length - 1];
      if (cur.length > 0 && (cur.length >= MAX_WORDS || chars > MAX_CHARS || /[.?!:;,]$/.test(prev?.text ?? ""))) {
        sceneChunks.push({ words: cur });
        cur = [];
      }
      cur.push({ text: w.text, from: offset + Math.round(w.start * fps), end: offset + Math.round(w.end * fps) });
    }
    if (cur.length) sceneChunks.push({ words: cur });

    sceneChunks.forEach((c, ci) => {
      const first = c.words[0]!;
      const last = c.words[c.words.length - 1]!;
      const next = sceneChunks[ci + 1]?.words[0];
      const to = next ? next.from : Math.min(sceneEnd, last.end + Math.round(HOLD_SECONDS * fps));
      chunks.push({ words: c.words.map(({ text, from }) => ({ text, from })), from: first.from, to });
    });
  });
  return chunks;
}

export function Captions({ chunks }: { chunks: Chunk[] }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const chunk = chunks.find((c) => frame >= c.from && frame < c.to);
  if (!chunk) return null;
  const p = spring({ frame: frame - chunk.from, fps, config: { damping: 18, stiffness: 260 } });

  return (
    <div
      style={{
        position: "absolute",
        top: LAYOUT.captionTop,
        left: 60,
        right: 60,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: "8px 4px",
        opacity: p,
        transform: `scale(${0.9 + 0.1 * p})`,
      }}
    >
      {chunk.words.map((w, i) => {
        const until = chunk.words[i + 1]?.from ?? chunk.to;
        const active = frame >= w.from && frame < until;
        const spoken = frame >= w.from;
        return (
          <span
            key={i}
            style={{
              fontFamily: FONT_BODY,
              fontWeight: 800,
              fontSize: 66,
              lineHeight: 1.15,
              padding: "0 10px",
              color: C.white,
              opacity: spoken ? 1 : 0.55,
              textShadow: "0 4px 20px rgba(0,0,0,0.45)",
              // A palavra que está a ser dita leva o marca-texto, como os títulos.
              ...(active ? marker(1, palette.accent) : {}),
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
}
