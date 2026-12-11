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
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { InitiativeDetailDTO, InitiativeSummaryDTO, Paginated } from "@estadodalei/shared";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { z } from "zod";
import { normWord } from "../src/anim";
import { FPS, TRANSITION_FRAMES } from "../src/theme";
import type { LeiProps, Scene, VideoData, Word } from "../src/types";
import { syncAssets } from "./assets";
import { buildScenes, defaultSource, instagramCaption, roteiroFromExplanation, RoteiroSchema, type Roteiro } from "./roteiro";

const ROOT = path.resolve(import.meta.dirname, "..");
const ROTEIROS = path.join(ROOT, "roteiros");
const OUT = path.join(ROOT, "out");
const COMPOSITION = "LeiExplicada";

/** Pausa depois da última palavra de cada cena (maior do que a transição, para as vozes não se sobreporem). */
const PAD_SECONDS = 0.5;
/** Tempo extra no ecrã final. */
const END_HOLD_SECONDS = 1.6;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: "string", default: process.env.ESTADODALEI_API ?? "https://estadodalei.pt" },
    all: { type: "boolean", default: false },
    explained: { type: "boolean", default: false },
    "no-render": { type: "boolean", default: false },
  },
});

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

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

type Narration = { file: string; duration: number; words: Word[] };

/** Gera a narração de cada texto. Os ficheiros já gerados (mesma voz, ritmo e texto) são reaproveitados. */
function narrate(dir: string, voice: string, rate: string, texts: string[]): Narration[] {
  const items = texts.map((text) => {
    const hash = createHash("sha1").update(`${voice}|${rate}|${text}`).digest("hex").slice(0, 12);
    return { text, out: path.join(dir, `${hash}.mp3`), meta: path.join(dir, `${hash}.json`) };
  });
  const missing = items.filter((i) => !existsSync(i.out) || !existsSync(i.meta));
  if (missing.length) {
    console.log(`  voz: ${missing.length} ${missing.length === 1 ? "frase" : "frases"} (${voice}, ${rate})`);
    const r = spawnSync(
      "uv",
      ["run", "--quiet", "--no-project", "--with", "edge-tts==7.4.2", "--with", "mutagen", "python", "-I", path.join(ROOT, "scripts/tts.py")],
      { input: JSON.stringify({ voice, rate, items: missing.map(({ text, out }) => ({ text, out })) }), encoding: "utf8", stdio: ["pipe", "inherit", "inherit"] },
    );
    if ((r.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") throw new Error("Falta o uv (https://docs.astral.sh/uv/), que corre o gerador de voz.");
    if (r.status !== 0) throw new Error("A voz falhou. As frases já geradas ficam guardadas: volta a correr para continuar.");
  }
  return items.map((i) => ({ file: path.basename(i.out), ...(JSON.parse(readFileSync(i.meta, "utf8")) as Omit<Narration, "file">) }));
}

/**
 * A voz devolve as palavras sem pontuação (e junta às vezes várias, como "28 de outubro");
 * vai buscar a pontuação ao texto original, para as legendas ficarem como foram escritas.
 */
function withPunctuation(say: string, words: Word[]): Word[] {
  const tokens = say.split(/\s+/).filter(Boolean);
  const norms = tokens.map(normWord);
  const out: Word[] = [];
  let t = 0;
  let rest = ""; // parte do último token ainda por dizer (quando a voz o divide em várias palavras)
  for (const w of words) {
    const parts = w.text.split(/\s+/).map(normWord).filter(Boolean);
    const last = parts.at(-1);
    if (!last) continue;
    const prev = out.at(-1);
    if (prev && rest && rest.startsWith(parts.join(""))) {
      rest = rest.slice(parts.join("").length);
      prev.end = w.end;
      continue;
    }
    let found = -1;
    for (let k = t; k < Math.min(tokens.length, t + 4) && found === -1; k++) {
      if (parts.every((p, j) => (j < parts.length - 1 ? norms[k + j] === p : norms[k + j]?.startsWith(p)))) found = k;
    }
    if (found === -1) {
      out.push({ ...w });
      rest = "";
      continue;
    }
    const end = found + parts.length - 1;
    out.push({ ...w, text: tokens.slice(found, end + 1).join(" ") });
    rest = (norms[end] ?? "").slice(last.length);
    t = end + 1;
  }
  return out;
}

async function prepare(id: string): Promise<VideoData> {
  const ini = await getJson<InitiativeDetailDTO>(`${opts.api}/api/initiatives/${id}`);
  const roteiro = loadRoteiro(ini);
  const drafts = buildScenes(roteiro, ini);
  const dir = path.join(ROOT, "public", "leis", id);
  mkdirSync(dir, { recursive: true });

  const voice = narrate(dir, roteiro.voice, roteiro.rate, drafts.map((d) => d.say));
  const scenes: Scene[] = drafts.map((d, i) => {
    const n = voice[i]!;
    // A voz acaba com quase 1 s de silêncio: a cena dura até à última palavra, mais a pausa.
    const spoken = n.words.at(-1)?.end ?? n.duration;
    const hold = i === drafts.length - 1 ? END_HOLD_SECONDS : PAD_SECONDS;
    return { ...d, audio: `leis/${id}/${n.file}`, frames: Math.ceil((spoken + hold) * FPS), words: withPunctuation(d.say, n.words) };
  });

  // Apaga narrações antigas (texto alterado).
  const keep = new Set(["video.json", ...voice.flatMap((n) => [n.file, n.file.replace(/\.mp3$/, ".json")])]);
  for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(path.join(dir, f));

  const data: VideoData = {
    id,
    code: ini.code,
    title: ini.title,
    source: roteiro.source ?? defaultSource(ini),
    scenes,
  };
  writeFileSync(path.join(dir, "video.json"), JSON.stringify(data, null, 2));
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `${id}.txt`), instagramCaption(ini, roteiro, drafts));

  const seconds = scenes.reduce((s, x) => s + x.frames, 0) / FPS - ((scenes.length - 1) * TRANSITION_FRAMES) / FPS;
  console.log(`  ${scenes.length} cenas, ${seconds.toFixed(1)} s`);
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
  syncAssets();
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), rootDir: ROOT });

  for (const data of ready) {
    try {
      await render(serveUrl, data);
    } catch (error) {
      console.error(`  ✗ ${data.id}: ${(error as Error).message}`);
    }
  }
}

async function render(serveUrl: string, data: VideoData) {
  const inputProps: LeiProps = { id: data.id };
  const composition = await selectComposition({ serveUrl, id: COMPOSITION, inputProps });
  const raw = path.join(OUT, `${data.id}.raw.mp4`);
  const video = path.join(OUT, `${data.id}.mp4`);
  let shown = -1;
  await renderMedia({
    composition,
    serveUrl,
    inputProps,
    codec: "h264",
    crf: 18,
    audioBitrate: "192k",
    outputLocation: raw,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== shown) process.stdout.write(`  render ${data.id}: ${(shown = pct)}%\r`);
    },
  });
  normalizeLoudness(raw, video);
  rmSync(raw);

  // Capa: o fim da primeira cena, sem legendas.
  const coverProps: LeiProps = { id: data.id, cover: true };
  const coverComposition = await selectComposition({ serveUrl, id: COMPOSITION, inputProps: coverProps });
  const first = data.scenes[0]!;
  await renderStill({
    composition: coverComposition,
    serveUrl,
    inputProps: coverProps,
    frame: Math.max(0, first.frames - TRANSITION_FRAMES - 1),
    output: path.join(OUT, `${data.id}-capa.jpg`),
    imageFormat: "jpeg",
    jpegQuality: 92,
  });
  console.log(`  ✓ ${path.relative(process.cwd(), video)} (+ capa e legenda)        `);
}

/**
 * Som ao nível habitual nas redes sociais (-14 LUFS); a voz sai bastante mais baixa.
 * Usa o ffmpeg que vem com o Remotion e copia o vídeo sem o voltar a codificar.
 */
function normalizeLoudness(input: string, output: string) {
  const r = spawnSync(
    path.join(ROOT, "node_modules/.bin/remotion"),
    ["ffmpeg", "-y", "-v", "error", "-i", input, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", output],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`Falhou a normalização do som: ${r.stderr || r.error?.message}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
