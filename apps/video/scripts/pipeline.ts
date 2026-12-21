/**
 * Passos comuns a todos os vídeos: narração (com cache), tempos das cenas, bundle e render.
 * Usado por make.ts (um vídeo por lei) e apresentacao.ts (o vídeo de apresentação).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { normWord } from "../src/anim";
import { FPS, TRANSITION_FRAMES } from "../src/theme";
import type { Draft, LeiProps, Scene, VideoData, Word } from "../src/types";
import { syncAssets } from "./assets";
import { rateToSpeed, synthXai } from "./tts-xai";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const OUT = path.join(ROOT, "out");

/** Pausa depois da última palavra de cada cena (maior do que a transição, para as vozes não se sobreporem). */
const PAD_SECONDS = 0.5;
/** Tempo extra no ecrã final. */
const END_HOLD_SECONDS = 1.6;

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

type Narration = { file: string; duration: number; words: Word[] };

/** Vozes xAI masculinas: se a xAI falhar, o edge-tts usa o Duarte para elas e a Raquel para as outras. */
const XAI_MALE = new Set(["perseus", "castor", "rex", "sal", "kepler", "orion", "zagan", "helios", "helix", "zenith", "atlas", "altair", "lux", "cosmo", "lumen", "sirius", "naksh", "rigel", "leo"]);

/** Narração de cada texto: voz "xai:<voz>" (API da xAI) ou voz do edge-tts. Se a xAI falhar, cai para o edge-tts. */
async function narrate(dir: string, voice: string, rate: string, texts: string[]): Promise<Narration[]> {
  if (!voice.toLowerCase().startsWith("xai:")) return narrateEdge(dir, voice, rate, texts);
  const xai = voice.slice(4).trim().toLowerCase();
  try {
    return await narrateXai(dir, xai, rate, texts);
  } catch (error) {
    const fallback = XAI_MALE.has(xai) ? "pt-PT-DuarteNeural" : "pt-PT-RaquelNeural";
    console.error(`  ✗ a xAI falhou (${(error as Error).message}); a usar o edge-tts (${fallback})`);
    return narrateEdge(dir, fallback, rate, texts);
  }
}

/** Uma chamada à xAI por texto (cena), com os tempos por palavra; o resultado fica em cache como no edge-tts. */
async function narrateXai(dir: string, xai: string, rate: string, texts: string[]): Promise<Narration[]> {
  const speed = rateToSpeed(rate);
  const items = texts.map((text) => {
    const hash = createHash("sha1").update(`xai:${xai}|${speed}|${text}`).digest("hex").slice(0, 12);
    return { text, out: path.join(dir, `${hash}.mp3`), meta: path.join(dir, `${hash}.json`) };
  });
  const missing = items.filter((i) => !existsSync(i.out) || !existsSync(i.meta));
  if (missing.length) console.log(`  voz: ${missing.length} ${missing.length === 1 ? "frase" : "frases"} (xai:${xai}, velocidade ${speed})`);
  for (const i of missing) {
    const meta = await synthXai(i.text, xai, speed, i.out);
    writeFileSync(i.meta, JSON.stringify(meta));
  }
  return items.map((i) => ({ file: path.basename(i.out), ...(JSON.parse(readFileSync(i.meta, "utf8")) as Omit<Narration, "file">) }));
}

/** Gera a narração de cada texto com o edge-tts. Os ficheiros já gerados (mesma voz, ritmo e texto) são reaproveitados. */
function narrateEdge(dir: string, voice: string, rate: string, texts: string[]): Narration[] {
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

/**
 * Narra as cenas e acerta a duração de cada uma pela voz. Os ficheiros ficam em public/leis/<id>/,
 * onde também é escrito o video.json; as narrações antigas (texto alterado) são apagadas.
 * `keep` são outros ficheiros dessa pasta a não apagar (ex.: imagens).
 */
export async function narrateVideo(
  id: string,
  drafts: Draft[],
  opts: { voice: string; rate: string; meta: Omit<VideoData, "id" | "scenes">; keep?: string[] },
): Promise<VideoData> {
  const dir = path.join(ROOT, "public", "leis", id);
  mkdirSync(dir, { recursive: true });

  const voice = await narrate(dir, opts.voice, opts.rate, drafts.map((d) => d.say));
  const scenes: Scene[] = drafts.map((d, i) => {
    const n = voice[i]!;
    // A voz acaba com quase 1 s de silêncio: a cena dura até à última palavra, mais a pausa.
    const spoken = n.words.at(-1)?.end ?? n.duration;
    const hold = i === drafts.length - 1 ? END_HOLD_SECONDS : PAD_SECONDS;
    return { ...d, audio: `leis/${id}/${n.file}`, frames: Math.ceil((spoken + hold) * FPS), words: withPunctuation(d.say, n.words) };
  });

  const keep = new Set(["video.json", ...(opts.keep ?? []), ...voice.flatMap((n) => [n.file, n.file.replace(/\.mp3$/, ".json")])]);
  for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(path.join(dir, f));

  const data: VideoData = { id, ...opts.meta, scenes };
  writeFileSync(path.join(dir, "video.json"), JSON.stringify(data, null, 2));

  const seconds = scenes.reduce((s, x) => s + x.frames, 0) / FPS - ((scenes.length - 1) * TRANSITION_FRAMES) / FPS;
  console.log(`  ${scenes.length} cenas, ${seconds.toFixed(1)} s`);
  return data;
}

/** Copia as fontes e os símbolos para public/ e faz o bundle (um só para todos os vídeos). */
export async function bundleProject(): Promise<string> {
  syncAssets();
  return bundle({ entryPoint: path.join(ROOT, "src/index.ts"), rootDir: ROOT });
}

/** out/<id>.mp4 e a capa out/<id>-capa.jpg (o fim da primeira cena, sem legendas). */
export async function render(serveUrl: string, compositionId: string, data: VideoData) {
  mkdirSync(OUT, { recursive: true });
  const inputProps: LeiProps = { id: data.id };
  const composition = await selectComposition({ serveUrl, id: compositionId, inputProps });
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

  const coverProps: LeiProps = { id: data.id, cover: true };
  const coverComposition = await selectComposition({ serveUrl, id: compositionId, inputProps: coverProps });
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

/** Texto do post, ao lado do vídeo. */
export function writeCaption(id: string, text: string) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `${id}.txt`), text);
}
