import { Composition } from "remotion";
import { calculateLeiMetadata, LeiExplicada } from "./LeiExplicada";
import { FPS, HEIGHT, WIDTH } from "./theme";

export function RemotionRoot() {
  return (
    <>
      {/* Um vídeo por lei (pnpm video <id>). */}
      <Composition
        id="LeiExplicada"
        component={LeiExplicada}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={FPS * 60}
        defaultProps={{ id: "356420" }}
        calculateMetadata={calculateLeiMetadata}
      />
      {/* O vídeo de apresentação do site (pnpm video:apresentacao): as mesmas peças, outras cenas. */}
      <Composition
        id="Apresentacao"
        component={LeiExplicada}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={FPS * 60}
        defaultProps={{ id: "apresentacao" }}
        calculateMetadata={calculateLeiMetadata}
      />
    </>
  );
}
