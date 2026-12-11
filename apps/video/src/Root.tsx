import { Composition } from "remotion";
import { calculateLeiMetadata, LeiExplicada } from "./LeiExplicada";
import { FPS, HEIGHT, WIDTH } from "./theme";

export function RemotionRoot() {
  return (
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
  );
}
