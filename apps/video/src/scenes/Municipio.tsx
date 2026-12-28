import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content } from "../components/ui";
import { FONT_BODY } from "../theme";
import type { MunicipioScene, Scene } from "../types";

export function Municipio({ scene }: { scene: Scene & MunicipioScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Content gap={36}>
      <Headline text={scene.place} size={120} delay={0} />
      <div style={rise(ease(frame, 8))}>
        <Body size={44}>{scene.label}</Body>
      </div>
      <div style={rise(pop(frame, fps, 12), 70)}>
        <Card>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 48, lineHeight: 1.28 }}>{scene.text}</div>
        </Card>
      </div>
    </Content>
  );
}
