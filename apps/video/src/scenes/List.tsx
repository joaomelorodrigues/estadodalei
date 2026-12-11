import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt } from "../anim";
import { Headline } from "../components/Headline";
import { Content } from "../components/ui";
import { FONT_DISPLAY } from "../theme";
import type { ListScene, Scene } from "../types";

/** Título e frases curtas, cada uma a entrar quando a narração a diz. */
export function List({ scene }: { scene: Scene & ListScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <Content gap={44}>
      <Headline text={scene.headline} size={104} delay={0} />
      <div>
        {scene.items.map((item, i) => {
          const at = frameAt(scene.words, item.at, fps, 24 + i * 24) - 3;
          return (
            <div
              key={item.text}
              style={{
                padding: "30px 0",
                borderTop: `3px solid rgba(255,255,255,${0.16 * ease(frame, at - 4, 10)})`,
              }}
            >
              <Headline text={item.text} size={62} delay={at} stagger={1.5} font={FONT_DISPLAY} weight={800} />
            </div>
          );
        })}
      </div>
    </Content>
  );
}
