import "./fonts";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { Fragment, useMemo } from "react";
import { AbsoluteFill, Audio, Easing, Sequence, staticFile, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { buildChunks, Captions } from "./components/Captions";
import { Background, Header, Progress } from "./components/Chrome";
import { Compare } from "./scenes/Compare";
import { Cta } from "./scenes/Cta";
import { Hook } from "./scenes/Hook";
import { Municipio } from "./scenes/Municipio";
import { Prazo } from "./scenes/Prazo";
import { Journey } from "./scenes/Journey";
import { List } from "./scenes/List";
import { Numbers } from "./scenes/Numbers";
import { Point } from "./scenes/Point";
import { Proposal } from "./scenes/Proposal";
import { Repo } from "./scenes/Repo";
import { Site } from "./scenes/Site";
import { Status } from "./scenes/Status";
import { Vote } from "./scenes/Vote";
import { PaletteProvider } from "./theme-context";
import { FONT_BODY, TRANSITION_FRAMES } from "./theme";
import { timeline } from "./timeline";
import type { LeiProps, Scene, VideoData } from "./types";

/** Lê public/leis/<id>/video.json (gerado por `pnpm video <id>`) e acerta a duração pela narração. */
export const calculateLeiMetadata: CalculateMetadataFunction<LeiProps> = async ({ props, abortSignal }) => {
  let data = props.data;
  if (!data) {
    const res = await fetch(staticFile(`leis/${props.id}/video.json`), { signal: abortSignal });
    if (!res.ok) {
      const cmd =
        props.id === "apresentacao"
          ? "pnpm video:apresentacao --no-render"
          : /^a\d+$/.test(props.id)
            ? `pnpm video:autarquia ${props.id.slice(1)} --no-render`
            : `pnpm video ${props.id} --no-render`;
      throw new Error(`Não há dados para o vídeo ${props.id}. Gera-os primeiro com: ${cmd}`);
    }
    data = (await res.json()) as VideoData;
  }
  return { durationInFrames: timeline(data.scenes).total, props: { ...props, data } };
};

function SceneView({ scene }: { scene: Scene }) {
  switch (scene.kind) {
    case "hook":
      return <Hook scene={scene} />;
    case "proposal":
      return <Proposal scene={scene} />;
    case "point":
      return <Point scene={scene} />;
    case "compare":
      return <Compare scene={scene} />;
    case "vote":
      return <Vote scene={scene} />;
    case "status":
      return <Status scene={scene} />;
    case "cta":
      return <Cta scene={scene} />;
    case "municipio":
      return <Municipio scene={scene} />;
    case "prazo":
      return <Prazo scene={scene} />;
    case "numbers":
      return <Numbers scene={scene} />;
    case "journey":
      return <Journey scene={scene} />;
    case "site":
      return <Site scene={scene} />;
    case "list":
      return <List scene={scene} />;
    case "repo":
      return <Repo scene={scene} />;
  }
}

export function LeiExplicada({ data, cover }: LeiProps) {
  const { fps } = useVideoConfig();
  const scenes = data?.scenes ?? [];
  const { starts } = useMemo(() => timeline(scenes), [scenes]);
  const chunks = useMemo(() => buildChunks(scenes, starts, fps), [scenes, starts, fps]);
  if (!data) return null;

  return (
    <PaletteProvider theme={data.theme}>
    <AbsoluteFill style={{ fontFamily: FONT_BODY }}>
      <Background />
      <TransitionSeries>
        {scenes.map((scene, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <TransitionSeries.Transition
                presentation={slide({ direction: "from-right" })}
                timing={linearTiming({ durationInFrames: TRANSITION_FRAMES, easing: Easing.inOut(Easing.cubic) })}
              />
            )}
            <TransitionSeries.Sequence durationInFrames={scene.frames}>
              <SceneView scene={scene} />
            </TransitionSeries.Sequence>
          </Fragment>
        ))}
      </TransitionSeries>
      <Header />
      {!cover && <Progress starts={starts} frames={scenes.map((s) => s.frames)} />}
      {!cover && <Captions chunks={chunks} />}
      {!cover &&
        scenes.map((scene, i) => (
          <Sequence key={i} from={starts[i] ?? 0} durationInFrames={scene.frames} layout="none">
            <Audio src={staticFile(scene.audio)} />
          </Sequence>
        ))}
    </AbsoluteFill>
    </PaletteProvider>
  );
}
