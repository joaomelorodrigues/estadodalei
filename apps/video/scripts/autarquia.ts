/**
 * Gera um vídeo vertical sobre um ato municipal (regulamento, plano, consulta pública).
 *
 *   pnpm video:autarquia 1204135983
 *   pnpm video:autarquia 1204135983 --no-render
 *
 * Os factos vêm de GET /api/municipal/:id. O texto explicativo está em roteiros/autarquias/<id>.json.
 * No disco, o vídeo usa o prefixo "a" (ex.: a1204135983) para não colidir com os ids da AR.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { MunicipalActDetailDTO } from "@estadodalei/shared";
import { z } from "zod";
import { longDate } from "../src/format";
import type { Draft, VideoData } from "../src/types";
import { bundleProject, getJson, narrateVideo, render, ROOT, writeCaption } from "./pipeline";

const ROTEIROS = path.join(ROOT, "roteiros", "autarquias");
const COMPOSITION = "Autarquia";

const text = z.string().trim().min(1, "falta escrever este texto");
const optional = z
  .string()
  .trim()
  .optional()
  .transform((s) => s || undefined);

const SceneInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hook"), headline: text, punch: optional, punchAt: optional, say: text }),
  z.object({ kind: z.literal("municipio"), place: text, label: text, text, say: text }),
  z.object({ kind: z.literal("point"), title: text, text, ref: optional, say: text }),
  z.object({ kind: z.literal("prazo"), until: text, note: text, how: text, say: text }),
  z.object({ kind: z.literal("cta"), tagline: optional, say: optional }),
]);

const RoteiroSchema = z.object({
  id: z.string(),
  voice: z.string().default("xai:ara"),
  rate: z.string().default("+0%"),
  source: optional,
  caption: optional,
  scenes: z.array(SceneInput).min(1),
});

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    "no-render": { type: "boolean", default: false },
  },
});

function videoId(id: string) {
  return `a${id}`;
}

function phaseLabel(act: MunicipalActDetailDTO): string {
  if (act.participation?.open) return act.participation.stage === "preventive" ? "Aberto a sugestões" : "Em consulta pública";
  if (act.phase === "approved") return act.kind === "amendment" ? "Alteração aprovada" : "Aprovado";
  if (act.phase === "consultation") return "Consulta pública";
  if (act.phase === "started") return "Procedimento iniciado";
  return act.summary;
}

function buildScenes(roteiro: z.output<typeof RoteiroSchema>, act: MunicipalActDetailDTO): Draft[] {
  let point = 0;
  const points = roteiro.scenes.filter((s) => s.kind === "point").length;
  return roteiro.scenes.map((scene) => {
    if (scene.kind === "hook") return { ...scene, punch: scene.punch ?? null, punchAt: scene.punchAt ?? null };
    if (scene.kind === "point") {
      point += 1;
      return { ...scene, index: point, total: points, ref: scene.ref ?? null };
    }
    if (scene.kind === "cta") {
      return {
        kind: "cta",
        tagline: scene.tagline ?? `${act.municipality.name}: ${phaseLabel(act)}`,
        action: "Segue para saberes mais.",
        footer: `Fonte: ${roteiro.source ?? `${act.actType} ${act.number ?? ""}`.trim()} · ${act.drUrl}`,
        say: scene.say ?? "Vê as consultas abertas em estadodalei ponto pt, na página Autarquias.",
      };
    }
    return scene;
  });
}

async function prepare(id: string): Promise<VideoData> {
  const file = path.join(ROTEIROS, `${id}.json`);
  if (!existsSync(file)) throw new Error(`Falta o roteiro roteiros/autarquias/${id}.json`);
  const parsed = RoteiroSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) throw new Error(`roteiros/autarquias/${id}.json está incompleto:\n${z.prettifyError(parsed.error)}`);
  const roteiro = parsed.data;
  const act = await getJson<MunicipalActDetailDTO>(`${opts.api}/api/municipal/${id}`);
  const drafts = buildScenes(roteiro, act);
  const vid = videoId(id);
  const data = await narrateVideo(vid, drafts, {
    voice: roteiro.voice,
    rate: roteiro.rate,
    meta: {
      code: `${act.actType} ${act.number ?? ""}`.trim(),
      title: act.summary,
      source: roteiro.source ?? `${act.actType} n.º ${act.number}, ${longDate(act.date)}`,
      theme: "autarquia",
    },
  });
  writeCaption(
    vid,
    roteiro.caption ??
      `${act.summary}\n\n${act.municipality.name}. Publicado a ${longDate(act.date)}.\n\n${act.drUrl}\n\nConsultas e regulamentos das câmaras em estadodalei.pt/autarquias`,
  );
  return data;
}

async function main() {
  const ids = positionals;
  if (ids.length === 0) {
    console.log("Indica o id do ato municipal (ex.: pnpm video:autarquia 1204135983).");
    process.exit(1);
  }
  mkdirSync(ROTEIROS, { recursive: true });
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
  console.log("A preparar o render…");
  const serveUrl = await bundleProject();
  for (const data of ready) {
    try {
      await render(serveUrl, COMPOSITION, data);
    } catch (error) {
      console.error(`  ✗ ${data.id}: ${(error as Error).message}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
