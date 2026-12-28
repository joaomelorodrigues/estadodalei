import { STAGES, type InitiativeStage } from "@estadodalei/shared";
import { Check, X } from "lucide-react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { pop } from "../anim";
import { usePalette } from "../theme-context";
import { C, FONT_BODY, FONT_DISPLAY } from "../theme";
import { Body } from "./ui";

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

export type StepState = "done" | "current" | "failed" | "todo";

const DOT = 56;

/**
 * As fases de uma lei, de cima para baixo. `states` e `lineFill` (0 a 1, a linha que liga uma fase
 * à seguinte) têm uma entrada por fase; `appear` é o frame em que cada uma entra.
 * Com `emphasize`, a fase atual fica maior e mostra `detail`.
 */
export function Stepper({
  states,
  lineFill,
  appear,
  emphasize = false,
  detail = null,
}: {
  states: StepState[];
  lineFill: number[];
  appear: number[];
  emphasize?: boolean;
  detail?: string | null;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = usePalette();
  const pulse = 1 + 0.18 * Math.abs(Math.sin(frame / 8));

  return (
    <div>
      {STAGES.map((stage, i) => {
        const state = states[i] ?? "todo";
        const done = state === "done";
        const current = state === "current" || state === "failed";
        const big = emphasize && current;
        const p = pop(frame, fps, appear[i] ?? 0);
        const fill = state === "failed" ? C.red : state === "current" ? C.white : done ? palette.accent : "transparent";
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
                  border: done || current ? "none" : "4px solid rgba(255,255,255,0.28)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transform: `scale(${p})`,
                  flexShrink: 0,
                }}
              >
                {done && <Check size={34} color={C.white} strokeWidth={3.4} />}
                {state === "failed" && <X size={34} color={C.white} strokeWidth={3.4} />}
                {state === "current" && <div style={{ width: 20, height: 20, borderRadius: 10, background: palette.accent }} />}
                {current && (
                  <div
                    style={{
                      position: "absolute",
                      inset: -10,
                      borderRadius: DOT,
                      border: `4px solid ${state === "failed" ? C.red : C.white}`,
                      opacity: 0.5,
                      transform: `scale(${pulse})`,
                    }}
                  />
                )}
              </div>
              {!last && (
                <div style={{ width: 6, flex: 1, minHeight: 30, background: "rgba(255,255,255,0.14)", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ width: "100%", height: `${(lineFill[i] ?? 0) * 100}%`, background: palette.accent }} />
                </div>
              )}
            </div>
            <div style={{ paddingTop: 4, paddingBottom: last ? 0 : 22 }}>
              <div
                style={{
                  fontFamily: big ? FONT_DISPLAY : FONT_BODY,
                  fontWeight: big ? 900 : 700,
                  fontSize: big ? 54 : 40,
                  color: C.white,
                  opacity: done || current ? 1 : 0.42,
                  lineHeight: 1.1,
                }}
              >
                {STEP_LABEL[stage.id]}
              </div>
              {big && detail && (
                <Body size={32} style={{ marginTop: 6 }}>
                  {detail}
                </Body>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
