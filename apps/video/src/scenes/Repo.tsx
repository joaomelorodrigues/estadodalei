import { Fragment } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Card, Content } from "../components/ui";
import { C, FONT_DISPLAY } from "../theme";
import type { RepoScene, Scene } from "../types";

/** O endereço do código, escrito letra a letra num cartão, e uma frase por baixo. */
export function Repo({ scene }: { scene: Scene & RepoScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const typeFrom = frameAt(scene.words, scene.typeAt, fps, 14);
  const textFrom = frameAt(scene.words, scene.textAt, fps, typeFrom + 40);
  const chars = Math.floor(Math.max(0, frame - typeFrom) * 1.2);
  const typed = scene.url.slice(0, chars);
  const caretOn = chars < scene.url.length || Math.floor(frame / 15) % 2 === 0;
  const card = pop(frame, fps, typeFrom - 8);
  // Só parte a linha a seguir às barras.
  const parts = typed.split(/(?<=\/)/);

  return (
    <Content gap={48}>
      <Headline text={scene.headline} size={104} delay={0} />
      <Card style={{ opacity: Math.min(1, card * 1.5), transform: `translateY(${(1 - card) * 60}px)`, padding: "52px 56px" }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 64, lineHeight: 1.15, color: C.navy, minHeight: 64 * 1.15 * 3, wordBreak: "keep-all" }}>
          {parts.map((part, i) => (
            <Fragment key={i}>
              {i > 0 && <wbr />}
              {part}
            </Fragment>
          ))}
          <span
            style={{
              display: "inline-block",
              width: 6,
              height: 62,
              marginLeft: 6,
              verticalAlign: "-8px",
              background: C.blue,
              opacity: caretOn ? 1 : 0,
            }}
          />
        </div>
      </Card>
      <div style={rise(ease(frame, textFrom - 3, 16))}>
        <Body size={50} style={{ color: C.white }}>
          {scene.text}
        </Body>
      </div>
    </Content>
  );
}
