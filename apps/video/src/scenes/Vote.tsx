import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, findWord, pop, rise } from "../anim";
import { Body, Content, PartyLogo } from "../components/ui";
import { longDate } from "../format";
import { C, FONT_DISPLAY } from "../theme";
import type { Scene, VoteScene } from "../types";

type Row = { label: string; color: string; parties: string[] };

export function Vote({ scene }: { scene: Scene & VoteScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: Row[] = [
    { label: "A favor", color: "#22C55E", parties: scene.inFavour },
    { label: "Contra", color: "#EF4444", parties: scene.against },
    { label: "Abstenção", color: C.grey, parties: scene.abstention },
  ].filter((r) => r.parties.length > 0);

  // Cada símbolo aparece quando a narração diz o nome do partido.
  const appear: Record<string, number> = {};
  let cursor = 0;
  rows.forEach((row, ri) =>
    row.parties.forEach((p, pi) => {
      const i = findWord(scene.words, scene.spoken[p] ?? p, cursor);
      const w = scene.words[i];
      if (w) {
        appear[p] = Math.round(w.start * fps) - 2;
        cursor = i + 1;
      } else {
        appear[p] = 16 + ri * 18 + pi * 4;
      }
    }),
  );

  const result = pop(frame, fps, 2);
  const headline = scene.headline ?? (scene.approved ? "Aprovada" : "Chumbada");
  // Títulos longos (ex.: "Não admitido", "Requerimento aprovado") encolhem para caber na largura.
  const fontSize = headline.length <= 9 ? 150 : headline.length <= 13 ? 120 : Math.max(64, Math.floor(1500 / headline.length));
  const color = scene.tone === "neutral" ? C.white : scene.approved ? "#22C55E" : "#EF4444";
  const phase = scene.phase.charAt(0).toLowerCase() + scene.phase.slice(1);
  const context = scene.context ?? [scene.unanimous ? "Por unanimidade" : null, `na ${phase}`, scene.date ? `a ${longDate(scene.date)}` : null]
    .filter(Boolean)
    .join(", ");

  return (
    <Content gap={30}>
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontWeight: 900,
          fontSize,
          lineHeight: 0.95,
          letterSpacing: "-0.03em",
          color,
          opacity: Math.min(1, result * 2),
          transform: `scale(${0.8 + 0.2 * result})`,
          transformOrigin: "left center",
        }}
      >
        {headline}
      </div>
      <div style={rise(ease(frame, 6))}>
        <Body style={{ color: C.white, opacity: 0.85 }}>{context.charAt(0).toUpperCase() + context.slice(1)}</Body>
      </div>
      {rows.map((row) => (
        <div key={row.label} style={{ marginTop: 10 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 50, color: row.color, marginBottom: 18 }}>{row.label}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
            {row.parties.map((p) => {
              const s = pop(frame, fps, appear[p] ?? 0);
              return <PartyLogo key={p} code={p} size={124} style={{ transform: `scale(${s})`, opacity: Math.min(1, s * 2) }} />;
            })}
          </div>
        </div>
      ))}
    </Content>
  );
}
