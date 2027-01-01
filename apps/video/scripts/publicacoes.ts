/**
 * O que já foi publicado no Instagram, a partir do campo `published` de cada roteiro:
 *
 *   pnpm video:publicacoes                          publicados, por publicar e leis aprovadas sem vídeo
 *   pnpm video:publicacoes --marcar <id> <link>     regista a publicação no roteiro (--data AAAA-MM-DD, por omissão hoje)
 *
 * --api <url>: API das leis (por omissão https://estadodalei.pt; ex.: http://localhost:4000).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { InitiativeSummaryDTO, Paginated } from "@estadodalei/shared";
import { PublishedSchema } from "./roteiro";

const ROTEIROS = path.resolve(import.meta.dirname, "..", "roteiros");

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    marcar: { type: "string" },
    data: { type: "string", default: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date()) },
  },
});

interface RoteiroFile {
  id: string;
  published?: { date: string; instagram: string };
  voice?: string;
  scenes?: { kind: string; headline?: string }[];
}

function mark(id: string, link: string | undefined) {
  const file = path.join(ROTEIROS, `${id}.json`);
  if (!existsSync(file)) throw new Error(`roteiros/${id}.json não existe.`);
  const parsed = PublishedSchema.safeParse({ date: opts.data, instagram: link });
  if (!parsed.success) throw new Error("Indica a ligação do Reel (https://…) e, se for preciso, --data AAAA-MM-DD.");
  const { id: _id, published: _old, ...rest } = JSON.parse(readFileSync(file, "utf8")) as RoteiroFile;
  writeFileSync(file, `${JSON.stringify({ id, published: parsed.data, ...rest }, null, 2)}\n`);
  console.log(`✓ ${id} publicado a ${parsed.data.date}`);
}

async function list() {
  mkdirSync(ROTEIROS, { recursive: true });
  const roteiros = readdirSync(ROTEIROS)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .map((f) => JSON.parse(readFileSync(path.join(ROTEIROS, f), "utf8")) as RoteiroFile);
  const title = (r: RoteiroFile) => (r.scenes?.find((s) => s.kind === "hook")?.headline ?? "").replaceAll("**", "");
  const done = roteiros.filter((r) => r.published).sort((a, b) => b.published!.date.localeCompare(a.published!.date));

  console.log(`Publicados (${done.length}), do mais recente para o mais antigo:`);
  for (const r of done) console.log(`  ${r.published!.date}  ${r.id}  ${title(r)}  [${r.voice}]`);
  console.log("\nCom roteiro, por publicar:");
  for (const r of roteiros.filter((r) => !r.published)) console.log(`  ${r.id}  ${title(r)}`);

  const known = new Set(roteiros.map((r) => r.id));
  const laws: InitiativeSummaryDTO[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${opts.api}/api/initiatives?type=leis&status=aprovada,publicada&pageSize=50&page=${page}`);
    if (!res.ok) throw new Error(`a API respondeu ${res.status}`);
    const body = (await res.json()) as Paginated<InitiativeSummaryDTO>;
    laws.push(...body.items);
    if (page * body.pageSize >= body.total || body.items.length === 0) break;
  }
  const missing = laws.filter((l) => !known.has(l.id));
  console.log(`\nLeis aprovadas sem vídeo (${missing.length}), as mais recentes primeiro:`);
  for (const l of missing) console.log(`  ${l.lastActivityAt}  ${l.id}  ${l.status.padEnd(9)}  ${l.title.slice(0, 130)}`);
}

try {
  if (opts.marcar) mark(opts.marcar, positionals[0]);
  else await list();
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
