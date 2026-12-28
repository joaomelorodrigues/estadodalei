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
      {/* Um vídeo por ato municipal (pnpm video:autarquia <id>). O id no disco leva o prefixo "a". */}
      <Composition
        id="Autarquia"
        component={LeiExplicada}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={FPS * 60}
        defaultProps={{ id: "a1204135983" }}
        calculateMetadata={calculateLeiMetadata}
      />
      {/* Leis chumbadas (pnpm video <id> quando o estado é rejeitada): a mesma peça, paleta vinho. */}
      <Composition
        id="Chumbada"
        component={LeiExplicada}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={FPS * 60}
        defaultProps={{ id: "377305" }}
        calculateMetadata={calculateLeiMetadata}
      />
    </>
  );
}
