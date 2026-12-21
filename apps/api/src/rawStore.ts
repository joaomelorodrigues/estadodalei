/**
 * Arquivo dos ficheiros originais descarregados pelos scrapers (PDFs, imagens), só para uso interno.
 *
 * Cada ficheiro é guardado pelo SHA-256 do conteúdo (`ab/abcdef….pdf`): o mesmo ficheiro descarregado
 * duas vezes ocupa espaço uma vez, e um ficheiro alterado na fonte fica como versão nova ao lado da antiga.
 * Os metadados (URL de origem, data, tipo) ficam no MongoDB, junto do registo que usa o ficheiro.
 * A pasta é config.RAW_DATA_DIR: o volume raw-data no Docker, .data/raw fora dele.
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

export interface StoredFile {
  /** Caminho relativo à pasta do arquivo, a guardar no MongoDB. */
  key: string;
  sha256: string;
  size: number;
  /** false quando o ficheiro já estava no arquivo. */
  created: boolean;
}

const EXT = /^[a-z0-9]{1,8}$/;

function absolute(key: string): string {
  const full = path.resolve(config.RAW_DATA_DIR, key);
  if (!full.startsWith(config.RAW_DATA_DIR + path.sep)) throw new Error(`rawStore: chave inválida: ${key}`);
  return full;
}

/** Guarda o conteúdo e devolve a chave. `ext` sem ponto, ex.: "pdf". */
export async function putRaw(data: Uint8Array, ext: string): Promise<StoredFile> {
  const extension = ext.toLowerCase().replace(/^\./, "");
  if (!EXT.test(extension)) throw new Error(`rawStore: extensão inválida: ${ext}`);
  const sha256 = createHash("sha256").update(data).digest("hex");
  const key = `${sha256.slice(0, 2)}/${sha256}.${extension}`;
  const target = absolute(key);

  if (await rawExists(key)) return { key, sha256, size: data.byteLength, created: false };

  await fs.mkdir(path.dirname(target), { recursive: true });
  // Escreve num ficheiro temporário e renomeia: nunca fica um ficheiro a meio no arquivo.
  const tmp = `${target}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.rm(tmp, { force: true });
    throw err;
  }
  return { key, sha256, size: data.byteLength, created: true };
}

export async function getRaw(key: string): Promise<Buffer> {
  return fs.readFile(absolute(key));
}

export async function rawExists(key: string): Promise<boolean> {
  try {
    await fs.access(absolute(key));
    return true;
  } catch {
    return false;
  }
}

/** Caminho absoluto, para ferramentas que leem diretamente do disco (ex.: OCR). */
export function rawPath(key: string): string {
  return absolute(key);
}
