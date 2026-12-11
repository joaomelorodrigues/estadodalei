/**
 * Copia para public/ as fontes e os símbolos dos partidos, a partir das mesmas origens do site
 * (os pacotes @fontsource-variable e apps/site/public/parties). O Studio e o render só servem
 * ficheiros de dentro de public/, por isso corre antes de cada um (pnpm studio e pnpm video).
 */
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);

const FONTS: Record<string, string> = {
  "figtree.woff2": "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  "red-hat-display.woff2": "@fontsource-variable/red-hat-display/files/red-hat-display-latin-wght-normal.woff2",
};
const PARTIES = path.resolve(ROOT, "../site/public/parties");

export function syncAssets() {
  const fonts = path.join(ROOT, "public/fonts");
  mkdirSync(fonts, { recursive: true });
  for (const [name, spec] of Object.entries(FONTS)) copyFileSync(require.resolve(spec), path.join(fonts, name));

  const parties = path.join(ROOT, "public/parties");
  mkdirSync(parties, { recursive: true });
  for (const f of readdirSync(PARTIES)) copyFileSync(path.join(PARTIES, f), path.join(parties, f));
}

if (process.argv[1] === import.meta.filename) syncAssets();
