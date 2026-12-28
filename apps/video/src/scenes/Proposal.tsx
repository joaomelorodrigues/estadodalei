import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content, marker, PartyLogo } from "../components/ui";
import { usePalette, useTheme } from "../theme-context";
import { C, FONT_BODY, FONT_DISPLAY } from "../theme";
import type { ProposalScene, Scene } from "../types";

export function Proposal({ scene }: { scene: Scene & ProposalScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const rejected = useTheme() === "chumbada";
  const twist = scene.twist ?? (rejected ? "Foi chumbada. Não avança." : null);
  const twistFrame = frameAt(scene.words, scene.twistAt, fps, Math.round(scene.frames * 0.45));
  // Quando a narração chega à reviravolta, o texto proposto é riscado a vermelho.
  const strike = twist ? ease(frame, twistFrame, 14) : 0;

  return (
    <Content gap={40}>
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        {scene.authors.slice(0, 3).map((a) => (
          <PartyLogo key={a} code={a} size={110} style={{ transform: `scale(${pop(frame, fps, 0)})` }} />
        ))}
        <Headline text={scene.title} size={84} delay={2} />
      </div>
      <div style={rise(ease(frame, 6))}>
        <Body>{scene.meta}</Body>
      </div>
      <div style={rise(pop(frame, fps, 10), 60)}>
        <Card style={{ position: "relative", opacity: 1 - 0.25 * strike }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 150, lineHeight: 0.6, color: palette.accent, height: 70 }}>“</div>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 60, lineHeight: 1.16, letterSpacing: "-0.01em" }}>
            <span style={marker(strike, C.red, "9px", "58%")}>{scene.text}</span>
          </div>
        </Card>
      </div>
      {twist && <Headline text={twist} size={56} font={FONT_BODY} weight={800} delay={twistFrame + 8} stagger={1} />}
    </Content>
  );
}
