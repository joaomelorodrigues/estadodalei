import { createContext, useContext, type ReactNode } from "react";
import { PALETTES, type Palette, type VideoThemeName } from "./theme";

const PaletteContext = createContext<Palette>(PALETTES.lei);
const ThemeContext = createContext<VideoThemeName>("lei");

export function PaletteProvider({ theme, children }: { theme?: VideoThemeName; children: ReactNode }) {
  const name = theme ?? "lei";
  return (
    <ThemeContext.Provider value={name}>
      <PaletteContext.Provider value={PALETTES[name]}>{children}</PaletteContext.Provider>
    </ThemeContext.Provider>
  );
}

export function usePalette(): Palette {
  return useContext(PaletteContext);
}

export function useTheme(): VideoThemeName {
  return useContext(ThemeContext);
}
