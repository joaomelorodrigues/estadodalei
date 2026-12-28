import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content } from "../components/ui";
import { FONT_BODY } from "../theme";
import type { PrazoScene, Scene } from "../types";

export function Prazo({ scene }: { scene: Scene & PrazoScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Content gap={32}>
      <Headline text="Até quando podes **opinar**?" size={84} delay={0} />
      <div style={rise(pop(frame, fps, 8), 60)}>
        <Card>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 64, lineHeight: 1.15 }}>{scene.until}</div>
        </Card>
      </div>
      <div style={rise(ease(frame, 16))}>
        <Body size={36}>{scene.note}</Body>
      </div>
      <div style={rise(ease(frame, 22))}>
        <Body size={36} style={{ color: "#FFFFFF" }}>
          {scene.how}
        </Body>
      </div>
    </Content>
  );
}
