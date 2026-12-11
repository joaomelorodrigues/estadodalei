import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop, rise } from "../anim";
import { Body, Content } from "../components/ui";
import { C, FONT_DISPLAY } from "../theme";
import type { NumbersScene, Scene } from "../types";

const COLOR = { green: "#22C55E", red: "#EF4444", white: C.white } as const;
const fmt = (n: number) => n.toLocaleString("pt-PT");

export function Numbers({ scene }: { scene: Scene & NumbersScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const count = Math.round(scene.total * ease(frame, 2, 34));

  return (
    <Content gap={24}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 250, lineHeight: 0.9, letterSpacing: "-0.04em", color: C.white }}>
        {fmt(count)}
      </div>
      <div style={rise(ease(frame, 8))}>
        <Body size={50} style={{ color: C.white }}>
          {scene.label}
        </Body>
      </div>
      <div style={{ height: 3, background: "rgba(255,255,255,0.16)", margin: "22px 0 10px", transformOrigin: "left", transform: `scaleX(${ease(frame, 12, 20)})` }} />
      {scene.rows.map((row, i) => {
        const at = frameAt(scene.words, row.at, fps, 40 + i * 30) - 3;
        const p = pop(frame, fps, at);
        const value = Math.round(row.value * ease(frame, at, 16));
        return (
          <div
            key={row.label}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 28,
              opacity: Math.min(1, p * 1.6),
              transform: `translateX(${(1 - p) * -60}px)`,
            }}
          >
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 132, lineHeight: 1, letterSpacing: "-0.03em", color: COLOR[row.color], minWidth: 290 }}>
              {fmt(value)}
            </span>
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 64, color: C.white }}>{row.label}</span>
          </div>
        );
      })}
    </Content>
  );
}
