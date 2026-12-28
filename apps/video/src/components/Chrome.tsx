/** O que fica fixo por cima das cenas: fundo, cabeçalho e barra de progresso. */
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { usePalette, useTheme } from "../theme-context";
import { C, FONT_DISPLAY, LAYOUT, TRANSITION_FRAMES } from "../theme";

export function Background() {
  const frame = useCurrentFrame();
  const palette = usePalette();
  const t = frame / 30;
  const x1 = 80 + Math.sin(t * 0.35) * 8;
  const y1 = 14 + Math.cos(t * 0.3) * 6;
  const x2 = 8 + Math.cos(t * 0.25) * 10;
  const y2 = 88 + Math.sin(t * 0.3) * 5;
  const mask = "linear-gradient(180deg, transparent 0%, black 22%, black 68%, transparent 100%)";
  return (
    <AbsoluteFill style={{ backgroundColor: palette.bg }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${x1}% ${y1}%, rgba(${palette.glow},0.6) 0%, rgba(${palette.glow},0) 48%),
                       radial-gradient(circle at ${x2}% ${y2}%, rgba(${palette.glow},0.42) 0%, rgba(${palette.glow},0) 42%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.05) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,0.05) 2px, transparent 2px)",
          backgroundSize: "90px 90px",
          backgroundPosition: `0 ${-((frame * 0.5) % 90)}px`,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      />
    </AbsoluteFill>
  );
}

/** Marca do site. Nas chumbadas, a palavra fica visível em todas as cenas e na capa. */
export function Header() {
  const theme = useTheme();
  const palette = usePalette();
  return (
    <div
      style={{
        position: "absolute",
        top: 160,
        left: LAYOUT.padX,
        right: LAYOUT.padX,
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 24,
      }}
    >
      <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 42, color: C.white, letterSpacing: "-0.01em" }}>
        estadodalei.pt
      </span>
      {theme === "chumbada" && (
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 42, color: palette.accentLight, letterSpacing: "-0.02em" }}>
          Chumbada
        </span>
      )}
    </div>
  );
}

/** Barra de progresso por cena, como nas stories. */
export function Progress({ starts, frames }: { starts: number[]; frames: number[] }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", top: 112, left: LAYOUT.padX, right: LAYOUT.padX, display: "flex", gap: 10 }}>
      {starts.map((start, i) => {
        const len = Math.max(1, (frames[i] ?? 1) - TRANSITION_FRAMES);
        const p = interpolate(frame, [start, start + len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <div key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: "rgba(255,255,255,0.2)", overflow: "hidden" }}>
            <div style={{ width: `${p * 100}%`, height: "100%", background: C.white, borderRadius: 4 }} />
          </div>
        );
      })}
    </div>
  );
}
