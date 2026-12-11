/**
 * Cria o roteiro de uma lei a partir do modelo (o template do vídeo):
 *
 *   pnpm video:novo 377440        → apps/video/roteiros/377440.json
 *
 * O ficheiro traz a estrutura do vídeo com os textos por escrever, uma dica em cada cena e,
 * em `official`, os factos e as ligações para o texto inicial e o texto aprovado.
 * Depois de escrito e revisto: pnpm video 377440
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { InitiativeDetailDTO } from "@estadodalei/shared";
import { roteiroTemplate } from "./roteiro";

const ROTEIROS = path.resolve(import.meta.dirname, "..", "roteiros");

const { values: opts, positionals: ids } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    force: { type: "boolean", default: false },
  },
});

if (ids.length === 0) {
  console.log("Indica o id da lei na AR, ex.: pnpm video:novo 377440");
  process.exit(1);
}

mkdirSync(ROTEIROS, { recursive: true });
for (const id of ids) {
  const file = path.join(ROTEIROS, `${id}.json`);
  if (existsSync(file) && !opts.force) {
    console.log(`✗ roteiros/${id}.json já existe (--force para o substituir).`);
    continue;
  }
  const res = await fetch(`${opts.api}/api/initiatives/${id}`, { headers: { accept: "application/json" } });
  if (!res.ok) {
    console.log(`✗ ${id}: a API respondeu ${res.status}.`);
    continue;
  }
  const ini = (await res.json()) as InitiativeDetailDTO;
  writeFileSync(file, `${JSON.stringify(roteiroTemplate(ini), null, 2)}\n`);
  console.log(`✓ roteiros/${id}.json: ${ini.code}, ${ini.title}`);
}
