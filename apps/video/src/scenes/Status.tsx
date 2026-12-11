import { STAGES, type InitiativeStage } from "@estadodalei/shared";
import { Check, X } from "lucide-react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop, rise } from "../anim";
import { Headline } from "../components/Headline";
import { Body, Content } from "../components/ui";
import { C, FONT_BODY, FONT_DISPLAY } from "../theme";
import type { Scene, StatusScene } from "../types";

/** Nomes das fases em linguagem simples (a ordem é a de STAGES). */
const STEP_LABEL: Record<InitiativeStage, string> = {
  entrada: "Entrada no Parlamento",
  discussao: "Discussão",
  generalidade: "Votação na generalidade",
  especialidade: "Especialidade (artigo a artigo)",
  "votacao-final": "Votação final global",
  promulgacao: "Presidente da República",
  publicacao: "Diário da República",
};

const DOT = 56;

export function Status({ scene }: { scene: Scene & StatusScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const current = Math.max(0, STAGES.findIndex((s) => s.id === scene.stage));
  const failed = scene.status === "rejeitada" || scene.status === "vetada" || scene.status === "retirada";
  const complete = scene.status === "publicada";
  const pulse = 1 + 0.18 * Math.abs(Math.sin(frame / 8));

  return (
    <Content gap={34}>
      <Headline text="Em que estado está?" size={88} delay={0} />
      <div>
        {STAGES.map((stage, i) => {
          const done = i < current || (i === current && complete);
          const isCurrent = i === current && !complete;
          const p = pop(frame, fps, 6 + i * 4);
          const fill = isCurrent ? (failed ? C.red : C.white) : done ? C.blue : "transparent";
          const lineFill = interpolate(frame, [10 + i * 4, 16 + i * 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const last = i === STAGES.length - 1;
          return (
            <div key={stage.id} style={{ display: "flex", gap: 30, opacity: Math.min(1, p * 1.5) }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: DOT }}>
                <div
                  style={{
                    position: "relative",
                    width: DOT,
                    height: DOT,
                    borderRadius: DOT / 2,
                    background: fill,
                    border: done || isCurrent ? "none" : "4px solid rgba(255,255,255,0.28)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transform: `scale(${p})`,
                    flexShrink: 0,
                  }}
                >
                  {done && <Check size={34} color={C.white} strokeWidth={3.4} />}
                  {isCurrent && failed && <X size={34} color={C.white} strokeWidth={3.4} />}
                  {isCurrent && !failed && <div style={{ width: 20, height: 20, borderRadius: 10, background: C.blue }} />}
                  {isCurrent && (
                    <div
                      style={{
                        position: "absolute",
                        inset: -10,
                        borderRadius: DOT,
                        border: `4px solid ${failed ? C.red : C.white}`,
                        opacity: 0.5,
                        transform: `scale(${pulse})`,
                      }}
                    />
                  )}
                </div>
                {!last && (
                  <div style={{ width: 6, flex: 1, minHeight: 30, background: "rgba(255,255,255,0.14)", borderRadius: 3, overflow: "hidden" }}>
                    {i < current && <div style={{ width: "100%", height: `${lineFill * 100}%`, background: C.blue }} />}
                  </div>
                )}
              </div>
              <div style={{ paddingTop: 4, paddingBottom: last ? 0 : 22 }}>
                <div
                  style={{
                    fontFamily: isCurrent ? FONT_DISPLAY : FONT_BODY,
                    fontWeight: isCurrent ? 900 : 700,
                    fontSize: isCurrent ? 54 : 40,
                    color: C.white,
                    opacity: done || isCurrent ? 1 : 0.42,
                    lineHeight: 1.1,
                  }}
                >
                  {STEP_LABEL[stage.id]}
                </div>
                {isCurrent && scene.detail && (
                  <Body size={32} style={{ marginTop: 6 }}>
                    {scene.detail}
                  </Body>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {scene.note && (
        <div style={{ ...rise(ease(frame, 30, 16)), borderLeft: `6px solid ${C.blue}`, paddingLeft: 28 }}>
          <Body size={38} style={{ color: C.white }}>
            {scene.note}
          </Body>
        </div>
      )}
    </Content>
  );
}
