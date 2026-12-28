/**
 * Gera vídeos verticais (Reels, TikTok, Shorts) que explicam leis.
 *
 *   pnpm video 356420              roteiros/356420.json (ou a explicação revista) → out/356420.mp4
 *   pnpm video 356420 377440       várias leis de uma vez
 *   pnpm video --all               todos os roteiros da pasta roteiros/
 *   pnpm video --explained         todas as leis com explicação revista no site
 *
 * Opções:
 *   --api <url>     API de onde vêm os dados (por omissão https://estadodalei.pt; ex.: http://localhost:4000)
 *   --no-render     só gera a voz e os dados (para ver no Studio: pnpm --filter @estadodalei/video studio)
 *
 * Para cada lei: lê os dados oficiais, junta o roteiro, gera a narração (com cache), escreve
 * public/leis/<id>/video.json e faz o render de out/<id>.mp4, da capa e da legenda do post.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { InitiativeDetailDTO, InitiativeSummaryDTO, Paginated } from "@estadodalei/shared";
import { z } from "zod";
import type { VideoData } from "../src/types";
import { bundleProject, getJson, narrateVideo, render, ROOT, writeCaption } from "./pipeline";
import { buildScenes, defaultSource, instagramCaption, roteiroFromExplanation, RoteiroSchema, type Roteiro } from "./roteiro";

const ROTEIROS = path.join(ROOT, "roteiros");
const COMPOSITION = "LeiExplicada";
const COMPOSITION_CHUMBADA = "Chumbada";

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    all: { type: "boolean", default: false },
    explained: { type: "boolean", default: false },
    "no-render": { type: "boolean", default: false },
  },
});

/** Ids a gerar: os dados na linha de comandos, os roteiros todos ou as leis com explicação revista. */
async function resolveIds(): Promise<string[]> {
  const ids = new Set(positionals);
  if (opts.all) for (const f of readdirSync(ROTEIROS)) if (f.endsWith(".json") && !f.startsWith("_")) ids.add(f.slice(0, -5));
  if (opts.explained) {
    for (let page = 1; ; page++) {
      const res = await getJson<Paginated<InitiativeSummaryDTO>>(`${opts.api}/api/initiatives?type=todas&explained=true&page=${page}`);
      res.items.forEach((i) => ids.add(i.id));
      if (page * res.pageSize >= res.total || res.items.length === 0) break;
    }
  }
  return [...ids];
}

function loadRoteiro(ini: InitiativeDetailDTO): Roteiro {
  const file = path.join(ROTEIROS, `${ini.id}.json`);
  if (existsSync(file)) {
    const parsed = RoteiroSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    if (!parsed.success) throw new Error(`roteiros/${ini.id}.json está incompleto:\n${z.prettifyError(parsed.error)}`);
    return parsed.data;
  }
  const auto = roteiroFromExplanation(ini);
  if (auto) return auto;
  throw new Error(`A lei ${ini.id} não tem roteiro (roteiros/${ini.id}.json) nem explicação revista no site.`);
}

async function prepare(id: string): Promise<VideoData> {
  const ini = await getJson<InitiativeDetailDTO>(`${opts.api}/api/initiatives/${id}`);
  const roteiro = loadRoteiro(ini);
  const drafts = buildScenes(roteiro, ini);
  const data = await narrateVideo(id, drafts, {
    voice: roteiro.voice,
    rate: roteiro.rate,
    meta: {
      code: ini.code,
      title: ini.title,
      source: roteiro.source ?? defaultSource(ini),
      theme: ini.status === "rejeitada" ? "chumbada" : "lei",
    },
  });
  writeCaption(id, instagramCaption(ini, roteiro, drafts));
  return data;
}

async function main() {
  const ids = await resolveIds();
  if (ids.length === 0) {
    console.log("Indica pelo menos uma lei (ex.: pnpm video 356420), --all ou --explained.");
    process.exit(1);
  }

  const ready: VideoData[] = [];
  for (const id of ids) {
    console.log(`▸ ${id}`);
    try {
      ready.push(await prepare(id));
    } catch (error) {
      console.error(`  ✗ ${(error as Error).message}`);
    }
  }
  if (opts["no-render"] || ready.length === 0) return;

  // Um só bundle para todos os vídeos (a pasta public/ é copiada nesta altura, por isso vem depois da voz).
  console.log("A preparar o render…");
  const serveUrl = await bundleProject();

  for (const data of ready) {
    try {
      await render(serveUrl, data.theme === "chumbada" ? COMPOSITION_CHUMBADA : COMPOSITION, data);
    } catch (error) {
      console.error(`  ✗ ${data.id}: ${(error as Error).message}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
