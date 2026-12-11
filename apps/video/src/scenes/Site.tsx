import { Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop } from "../anim";
import { Headline } from "../components/Headline";
import { Content } from "../components/ui";
import { C, LAYOUT, WIDTH } from "../theme";
import type { Scene, SiteScene } from "../types";

const CARD_W = WIDTH - 2 * LAYOUT.padX;
/** Altura máxima do cartão (o que cabe por baixo de um título de duas linhas). */
const MAX_CARD_H = 720;
const SLIDE = 16;

/**
 * Capturas do site num cartão. Cada imagem entra por baixo quando a narração diz `at` e desce
 * devagar, como quem faz scroll, até mostrar o fundo antes de a seguinte entrar.
 */
export function Site({ scene }: { scene: Scene & SiteScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = scene.shots.length;
  const starts = scene.shots.map((s, i) => (i === 0 ? 8 : frameAt(scene.words, s.at, fps, Math.round((scene.frames * i) / n)) - 4));
  const card = pop(frame, fps, 6);
  const heights = scene.shots.map((s) => (CARD_W * s.height) / s.width);
  const cardH = Math.min(MAX_CARD_H, Math.max(...heights));

  return (
    <Content gap={40}>
      <Headline text={scene.headline} size={88} delay={0} />
      <div
        style={{
          position: "relative",
          width: CARD_W,
          height: cardH,
          borderRadius: 44,
          overflow: "hidden",
          background: C.white,
          boxShadow: "0 30px 80px rgba(0,0,0,0.35)",
          opacity: Math.min(1, card * 1.5),
          transform: `translateY(${(1 - card) * 80}px) scale(${0.94 + 0.06 * card})`,
        }}
      >
        {scene.shots.map((shot, i) => {
          const start = starts[i]!;
          const end = starts[i + 1] ?? scene.frames;
          const h = heights[i]!;
          const scroll = Math.max(0, h - cardH);
          const enter = i === 0 ? 1 : ease(frame, start, SLIDE);
          // O scroll começa depois de a imagem entrar e acaba um pouco antes da seguinte.
          const y = interpolate(frame, [start + SLIDE + 6, Math.max(start + SLIDE + 7, end - 12)], [0, -scroll], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.inOut(Easing.cubic),
          });
          if (frame < start - 1 && i > 0) return null;
          return (
            <div
              key={shot.image}
              style={{ position: "absolute", inset: 0, background: C.white, transform: `translateY(${(1 - enter) * cardH}px)` }}
            >
              <Img src={staticFile(shot.image)} style={{ width: CARD_W, height: h, display: "block", transform: `translateY(${y}px)` }} />
            </div>
          );
        })}
      </div>
    </Content>
  );
}
