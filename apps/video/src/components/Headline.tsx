import { Fragment } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop } from "../anim";
import { usePalette } from "../theme-context";
import { C, FONT_DISPLAY } from "../theme";
import { marker } from "./ui";

/**
 * Divide "texto com **destaque**" em grupos de palavras, destacados ou não. `space` diz se havia
 * um espaço antes do grupo (para não separar a pontuação: "**coleiras**.").
 */
function parse(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/);
  return parts.flatMap((part, i) => {
    if (!part.trim()) return [];
    const hl = part.startsWith("**") && part.endsWith("**");
    const space = /^\s/.test(part) || /\s$/.test(parts[i - 1] ?? "");
    return [{ hl, space, words: (hl ? part.slice(2, -2) : part).trim().split(/\s+/) }];
  });
}

/**
 * Título palavra a palavra; as partes entre ** ganham o marca-texto azul depois de aparecerem.
 * As palavras são inline (e não inline-block) para a pontuação colada não ir sozinha para a linha seguinte.
 */
export function Headline({
  text,
  size,
  delay = 0,
  stagger = 2,
  font = FONT_DISPLAY,
  weight = 900,
  color = C.white,
}: {
  text: string;
  size: number;
  delay?: number;
  stagger?: number;
  font?: string;
  weight?: number;
  color?: string;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const groups = parse(text);
  const total = groups.reduce((n, g) => n + g.words.length, 0);
  const sweep = ease(frame, delay + total * stagger + 4, 12);
  let n = 0;

  return (
    <div style={{ fontFamily: font, fontWeight: weight, fontSize: size, lineHeight: 1.1, letterSpacing: "-0.02em", color }}>
      {groups.map((g, gi) => (
        <Fragment key={gi}>
          {gi > 0 && g.space && " "}
          <span style={g.hl ? { ...marker(sweep, palette.accent), padding: `0 ${size * 0.08}px`, margin: `0 -${size * 0.04}px` } : undefined}>
            {g.words.map((w, wi) => {
              const p = pop(frame, fps, delay + n++ * stagger);
              return (
                <Fragment key={wi}>
                  {wi > 0 && " "}
                  <span style={{ position: "relative", top: (1 - p) * size * 0.45, opacity: Math.min(1, p * 1.4) }}>
                    {w}
                  </span>
                </Fragment>
              );
            })}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
