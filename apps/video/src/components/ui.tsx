/**
 * Peças do template. Regra de design: só tipografia, cartões de texto e o marca-texto azul.
 * Nada de chips, etiquetas, ícones em cartão nem títulos pequenos em maiúsculas.
 */
import type { CSSProperties, ReactNode } from "react";
import { Img } from "remotion";
import { PARTY_LOGO } from "../parties";
import { usePalette } from "../theme-context";
import { C, FONT_BODY, FONT_DISPLAY, LAYOUT } from "../theme";

/**
 * Marca-texto: uma faixa por trás do texto que cresce da esquerda (`p` de 0 a 1).
 * Funciona em várias linhas. Com `thickness` fino e `position` a meio, é um risco.
 */
export function marker(p: number, color: string = C.blue, thickness = "46%", position = "82%"): CSSProperties {
  return {
    backgroundImage: `linear-gradient(${color}, ${color})`,
    backgroundRepeat: "no-repeat",
    backgroundSize: `${p * 100}% ${thickness}`,
    backgroundPosition: `0 ${position}`,
    boxDecorationBreak: "clone",
    WebkitBoxDecorationBreak: "clone",
  };
}

/**
 * Área do conteúdo de cada cena (entre o cabeçalho e as legendas). Por omissão começa sempre
 * à mesma altura, para o título não saltar entre cenas seguidas do mesmo tipo.
 */
export function Content({
  children,
  gap = 36,
  justify = "flex-start",
  align = "stretch",
}: {
  children: ReactNode;
  gap?: number;
  justify?: CSSProperties["justifyContent"];
  align?: CSSProperties["alignItems"];
}) {
  return (
    <div
      style={{
        position: "absolute",
        top: LAYOUT.contentTop,
        left: LAYOUT.padX,
        right: LAYOUT.padX,
        height: LAYOUT.contentBottom - LAYOUT.contentTop,
        display: "flex",
        flexDirection: "column",
        justifyContent: justify,
        alignItems: align,
        paddingTop: justify === "flex-start" ? 40 : 0,
        gap,
      }}
    >
      {children}
    </div>
  );
}

/** Texto corrido, para frases de contexto (datas, estado, fontes). */
export function Body({ children, size = 40, style }: { children: ReactNode; size?: number; style?: CSSProperties }) {
  const palette = usePalette();
  return (
    <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: size, lineHeight: 1.3, color: palette.accentLight, ...style }}>
      {children}
    </div>
  );
}

/** Símbolo do partido num círculo branco, como no site (PartyLogo). */
export function PartyLogo({ code, size, style }: { code: string; size: number; style?: CSSProperties }) {
  const logo = PARTY_LOGO[code];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        background: C.white,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 14px 34px rgba(0,0,0,0.28)",
        flexShrink: 0,
        ...style,
      }}
    >
      {logo ? (
        <Img src={logo} style={{ maxWidth: size * 0.66, maxHeight: size * 0.66, objectFit: "contain" }} />
      ) : (
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: code.length > 6 ? size * 0.13 : size * 0.24,
            color: C.navy,
            textAlign: "center",
            lineHeight: 1.05,
            padding: size * 0.08,
          }}
        >
          {code}
        </span>
      )}
    </div>
  );
}

/** Cartão branco com texto. */
export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: C.white,
        color: C.navy,
        borderRadius: 44,
        padding: "48px 52px",
        boxShadow: "0 30px 80px rgba(0,0,0,0.3)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
