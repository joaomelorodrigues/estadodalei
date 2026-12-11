/**
 * Símbolos dos partidos: os mesmos ficheiros do site (apps/site/public/parties, ver a origem e a
 * licença em apps/site/src/components/PartyIcon.tsx), copiados para public/parties por scripts/assets.ts.
 */
import { staticFile } from "remotion";

const FILES: Record<string, string> = {
  PSD: "psd.svg",
  PS: "ps.png",
  CH: "ch.svg",
  IL: "il.png",
  L: "livre.svg",
  PCP: "pcp.svg",
  "CDS-PP": "cds.svg",
  BE: "be.svg",
  PAN: "pan.png",
  JPP: "jpp.svg",
};

export const PARTY_LOGO: Record<string, string> = Object.fromEntries(
  Object.entries(FILES).map(([code, file]) => [code, staticFile(`parties/${file}`)]),
);
