import { useCurrentFrame } from "remotion";
import { ease, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Content, marker } from "../components/ui";
import { usePalette } from "../theme-context";
import { C, FONT_DISPLAY } from "../theme";
import type { CtaScene, Scene } from "../types";

export function Cta({ scene }: { scene: Scene & CtaScene }) {
  const frame = useCurrentFrame();
  const palette = usePalette();
  return (
    <Content gap={44} justify="center">
      <Headline text="estadodalei.pt" size={120} delay={0} />
      <div style={rise(ease(frame, 6))}>
        <Body size={54} style={{ color: C.white }}>
          {scene.tagline}
        </Body>
      </div>
      <div style={{ ...rise(ease(frame, 12)), fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 64, color: C.white }}>
        <span style={{ ...marker(ease(frame, 20, 12), palette.accent), padding: "0 10px", margin: "0 -6px" }}>{scene.action}</span>
      </div>
      <div style={rise(ease(frame, 24))}>
        <Body size={32}>{scene.footer}</Body>
      </div>
    </Content>
  );
}
