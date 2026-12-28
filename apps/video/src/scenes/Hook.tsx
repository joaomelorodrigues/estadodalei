import { useCurrentFrame, useVideoConfig } from "remotion";
import { ease, frameAt, pop } from "../anim";
import { Headline } from "../components/Headline";
import { Content, marker } from "../components/ui";
import { usePalette } from "../theme-context";
import { C, FONT_DISPLAY } from "../theme";
import type { HookScene, Scene } from "../types";

export function Hook({ scene }: { scene: Scene & HookScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const punchFrame = frameAt(scene.words, scene.punchAt, fps, Math.round(scene.frames * 0.55));
  const punch = pop(frame, fps, punchFrame);
  const punchSweep = ease(frame, punchFrame + 4, 10);

  return (
    <Content gap={56} justify="center">
      <Headline text={scene.headline} size={128} delay={2} />
      {scene.punch && (
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 96,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: C.white,
            opacity: Math.min(1, punch * 2),
            transform: `scale(${0.7 + 0.3 * punch})`,
            transformOrigin: "left center",
          }}
        >
          <span style={{ ...marker(punchSweep, palette.accent), padding: "0 10px", margin: "0 -6px" }}>{scene.punch}</span>
        </div>
      )}
    </Content>
  );
}
