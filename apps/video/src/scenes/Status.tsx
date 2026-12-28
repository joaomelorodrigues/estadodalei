import { STAGES } from "@estadodalei/shared";
import { interpolate, useCurrentFrame } from "remotion";
import { ease, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Stepper, type StepState } from "../components/Stepper";
import { Body, Content } from "../components/ui";
import { usePalette } from "../theme-context";
import { C } from "../theme";
import type { Scene, StatusScene } from "../types";

export function Status({ scene }: { scene: Scene & StatusScene }) {
  const frame = useCurrentFrame();
  const palette = usePalette();
  const current = Math.max(0, STAGES.findIndex((s) => s.id === scene.stage));
  const failed = scene.status === "rejeitada" || scene.status === "vetada" || scene.status === "retirada";
  const complete = scene.status === "publicada";

  const states = STAGES.map((_, i): StepState => {
    if (i < current || (i === current && complete)) return "done";
    if (i === current) return failed ? "failed" : "current";
    return "todo";
  });
  const lineFill = STAGES.map((_, i) =>
    i < current ? interpolate(frame, [10 + i * 4, 16 + i * 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0,
  );

  return (
    <Content gap={34}>
      <Headline text="Em que estado está?" size={88} delay={0} />
      <Stepper states={states} lineFill={lineFill} appear={STAGES.map((_, i) => 6 + i * 4)} emphasize detail={scene.detail} />
      {scene.note && (
        <div style={{ ...rise(ease(frame, 30, 16)), borderLeft: `6px solid ${palette.accent}`, paddingLeft: 28 }}>
          <Body size={38} style={{ color: C.white }}>
            {scene.note}
          </Body>
        </div>
      )}
    </Content>
  );
}
