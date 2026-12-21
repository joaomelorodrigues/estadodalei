/**
 * Narração com a API de texto para voz da xAI (POST https://api.x.ai/v1/tts).
 *
 * Pede o áudio em pt-PT com tempos por carácter (with_timestamps) e converte-os em palavras
 * ({ text, start, end } em segundos), o mesmo formato que o edge-tts devolve, para as legendas
 * e as animações continuarem sincronizadas. Precisa da variável de ambiente XAI_API_KEY.
 */
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Word } from "../src/types";

// A chave pode estar no .env da raiz do repositório (ignorado pelo git).
const ROOT_ENV = fileURLToPath(new URL("../../../.env", import.meta.url));
if (!process.env.XAI_API_KEY && existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);

const ENDPOINT = "https://api.x.ai/v1/tts";
const ATTEMPTS = 4;
const TIMEOUT_MS = 90_000;

export type XaiMeta = { duration: number; words: Word[] };

/** "+15%" (formato do edge-tts) → 1.15 (velocidade da xAI, entre 0.7 e 1.5). */
export function rateToSpeed(rate: string): number {
  const m = /^([+-]?\d+(?:\.\d+)?)%$/.exec(rate.trim());
  const speed = m ? 1 + Number(m[1]) / 100 : 1;
  return Math.min(1.5, Math.max(0.7, Math.round(speed * 100) / 100));
}

type XaiResponse = { audio: string; duration: number; audio_timestamps?: { graph_chars: string[]; graph_times: number[][] } };

/** Junta os tempos por carácter em palavras (separadas por espaços), sem a pontuação nas pontas. */
export function wordsFromChars(text: string, chars: string[], times: number[][], duration: number): Word[] {
  if (chars.length !== times.length || chars.join("") !== text) throw new Error("a xAI devolveu tempos que não correspondem ao texto");
  const words: Word[] = [];
  let i = 0;
  while (i < chars.length) {
    if (/\s/.test(chars[i]!)) {
      i++;
      continue;
    }
    const from = i;
    while (i < chars.length && !/\s/.test(chars[i]!)) i++;
    const token = chars.slice(from, i).join("").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!token) continue;
    const start = times[from]![0]!;
    const end = Math.min(duration, times[i - 1]![1]!);
    words.push({ text: token, start: Math.round(start * 1000) / 1000, end: Math.round(Math.max(end, start) * 1000) / 1000 });
  }
  return words;
}

async function requestOnce(text: string, voice: string, speed: number): Promise<XaiResponse> {
  const key = process.env.XAI_API_KEY;
  if (!key) throw new Error("falta a variável de ambiente XAI_API_KEY");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice_id: voice, language: "pt-PT", speed, with_timestamps: true }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = new Error("xAI TTS " + res.status + ": " + (await res.text()).slice(0, 200)) as Error & { retry?: boolean };
    err.retry = res.status === 408 || res.status === 429 || res.status >= 500;
    throw err;
  }
  return (await res.json()) as XaiResponse;
}

/** Gera o MP3 de uma frase e devolve a duração e o tempo de cada palavra. Tenta de novo nos erros passageiros. */
export async function synthXai(text: string, voice: string, speed: number, out: string): Promise<XaiMeta> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const p = await requestOnce(text, voice, speed);
      const ts = p.audio_timestamps;
      if (!p.audio || !ts) throw new Error("a xAI não devolveu áudio com tempos");
      const words = wordsFromChars(text, ts.graph_chars, ts.graph_times, p.duration);
      writeFileSync(out, Buffer.from(p.audio, "base64"));
      return { duration: p.duration, words };
    } catch (error) {
      lastError = error;
      const retry = (error as { retry?: boolean }).retry ?? ["TimeoutError", "TypeError", "AbortError"].includes((error as Error).name);
      if (!retry || attempt === ATTEMPTS) break;
      const wait = 2 * attempt;
      console.error("  voz: a xAI falhou, nova tentativa em " + wait + " s (" + (error as Error).message.slice(0, 80) + ")");
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
  throw lastError;
}
