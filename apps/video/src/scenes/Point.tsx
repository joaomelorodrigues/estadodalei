import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content } from "../components/ui";
import { usePalette, useTheme } from "../theme-context";
import { C, FONT_BODY, FONT_DISPLAY } from "../theme";
import type { PointScene, Scene } from "../types";

export function Point({ scene }: { scene: Scene & PointScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const rejected = useTheme() === "chumbada";
  const num = pop(frame, fps, 0);
  return (
    <Content gap={32}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 20 }}>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 220,
            lineHeight: 0.8,
            color: "transparent",
            WebkitTextStroke: `4px ${palette.accentLight}`,
            opacity: num,
            transform: `translateX(${interpolate(num, [0, 1], [-60, 0])}px)`,
            display: "inline-block",
          }}
        >
          {scene.index}
        </span>
        <span style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 40, color: C.white, opacity: 0.5 * ease(frame, 6) }}>
          de {scene.total}
        </span>
      </div>
      <Headline text={scene.title} size={96} delay={4} />
      <div style={rise(pop(frame, fps, 12), 70)}>
        <Card>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 50, lineHeight: 1.28 }}>{scene.text}</div>
        </Card>
      </div>
      {rejected && (
        <div style={rise(ease(frame, 18))}>
          <Body size={40} style={{ color: "#FFFFFF" }}>
            Foi chumbada. Não avançou.
          </Body>
        </div>
      )}
      {scene.ref && (
        <div style={rise(ease(frame, 22))}>
          <Body size={32}>Fonte: {scene.ref}</Body>
        </div>
      )}
    </Content>
  );
}
