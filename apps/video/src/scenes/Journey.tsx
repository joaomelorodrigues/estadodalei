import { STAGES } from "@estadodalei/shared";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { frameAt } from "../anim";
import { Headline } from "../components/Headline";
import { Stepper, type StepState } from "../components/Stepper";
import { Content } from "../components/ui";
import type { JourneyScene, Scene } from "../types";

/** O percurso completo de uma lei: as fases acendem-se uma a uma enquanto a narração o descreve. */
export function Journey({ scene }: { scene: Scene & JourneyScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const from = frameAt(scene.words, scene.from, fps, 20);
  const to = Math.max(from + 30, frameAt(scene.words, scene.to, fps, scene.frames - 30));
  const last = STAGES.length - 1;
  // Frame em que a lei chega a cada fase (a última chega quando a narração diz `to`).
  const reach = STAGES.map((_, i) => from + ((to - from) * i) / last);

  const states = STAGES.map((_, i): StepState => {
    if (frame >= (reach[i + 1] ?? to + 8)) return "done";
    if (frame >= reach[i]!) return "current";
    return "todo";
  });
  const lineFill = STAGES.map((_, i) =>
    i < last ? interpolate(frame, [reach[i]!, reach[i + 1]!], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0,
  );

  return (
    <Content gap={44}>
      <Headline text={scene.headline} size={88} delay={0} />
      <Stepper states={states} lineFill={lineFill} appear={STAGES.map((_, i) => 4 + i * 3)} />
    </Content>
  );
}
