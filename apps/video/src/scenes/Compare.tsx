import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content } from "../components/ui";
import { usePalette, useTheme } from "../theme-context";
import { FONT_BODY, FONT_DISPLAY } from "../theme";
import type { CompareScene, Scene } from "../types";

const heading = (color: string) => ({ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 40, color, marginBottom: 14 }) as const;

export function Compare({ scene }: { scene: Scene & CompareScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const rejected = useTheme() === "chumbada";
  const after = pop(frame, fps, frameAt(scene.words, "Depois", fps, Math.round(scene.frames * 0.5)));
  return (
    <Content gap={32}>
      <Headline text={scene.topic} size={88} delay={2} />
      {scene.total > 1 && (
        <div style={rise(ease(frame, 4))}>
          <Body size={34}>
            {scene.index} de {scene.total}
          </Body>
        </div>
      )}
      <div style={rise(pop(frame, fps, 8), 60)}>
        <Card style={{ background: palette.card, color: "#FFFFFF", boxShadow: "none", border: "2px solid rgba(255,255,255,0.14)" }}>
          <div style={heading(palette.accentLight)}>Antes</div>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 46, lineHeight: 1.26, opacity: 0.9 }}>{scene.before}</div>
        </Card>
      </div>
      <div style={rise(after, 80)}>
        <Card>
          <div style={heading(palette.accent)}>Depois</div>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 46, lineHeight: 1.26 }}>{scene.after}</div>
        </Card>
      </div>
      {rejected && (
        <div style={rise(ease(frame, 20))}>
          <Body size={40} style={{ color: "#FFFFFF" }}>
            Foi chumbada. Não avançou.
          </Body>
        </div>
      )}
    </Content>
  );
}
