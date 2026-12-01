/**
 * Passo "texts": lê o artigo 1.º ("Objeto") do texto de cada lei (projetos e propostas de lei).
 *
 * Corre depois da sincronização do Parlamento. Cada documento é descarregado uma vez e só volta
 * a ser lido se o ficheiro mudar na AR, se as regras de extração mudarem (TEXT_EXTRACTOR_VERSION)
 * ou depois de uma falha. Cada execução lê no máximo `limit` documentos, um de cada vez e com
 * uma pausa entre pedidos, para não sobrecarregar o site da AR.
 *
 * Falhas de rede (o servidor da AR em baixo ou a recusar pedidos) não contam como tentativas:
 * o documento volta a ser pedido na execução seguinte, e a execução pára ao fim de algumas falhas
 * seguidas. Só os erros definitivos (4xx, não é um PDF, demasiado grande) desistem ao fim de
 * MAX_ATTEMPTS.
 */
import { TYPE_GROUPS } from "@estadodalei/shared";
import { getLegislature } from "../legislature.js";
import { logger } from "../logger.js";
import { Initiative } from "../models.js";
import { HttpError } from "../sources/http.js";
import { fetchInitiativeObject, TEXT_EXTRACTOR_VERSION, textKey } from "../sources/initiativeText.js";

const log = logger("textos");
const LAW_TYPES = TYPE_GROUPS.leis!.codes;
const MAX_ATTEMPTS = 3;
/** Falhas de rede seguidas que fazem parar a execução (a AR está em baixo ou a recusar pedidos). */
const MAX_CONSECUTIVE_NETWORK_ERRORS = 5;
const PAUSE_MS = 1_000;
/** Por execução (a cada 3 h): o arquivo inicial (~760 leis) fica lido em cerca de um dia. */
export const TEXTS_PER_RUN = 150;

interface Candidate {
  _id: string;
  textUrl: string;
  officialText?: { status?: string; sourceKey?: string; version?: number; attempts?: number } | null;
}

function needsExtraction(doc: Candidate): boolean {
  const t = doc.officialText;
  if (!t?.status) return true;
  if (t.sourceKey !== textKey(doc.textUrl) || t.version !== TEXT_EXTRACTOR_VERSION) return true;
  return t.status === "error" && (t.attempts ?? 0) < MAX_ATTEMPTS;
}

/** Falha passageira: rede, tempo esgotado, 429 ou 5xx. */
function isTransient(err: unknown): boolean {
  if (err instanceof HttpError) return err.status === 429 || err.status >= 500;
  return err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError" || err.message === "fetch failed");
}

/** Mensagem com a causa de baixo nível, quando existe (ex.: "fetch failed (ECONNRESET)"). */
function describe(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause as { code?: string; message?: string } | undefined;
  const detail = cause?.code ?? cause?.message;
  return detail ? `${err.message} (${detail})` : err.message;
}

export async function extractOfficialTexts(limit = TEXTS_PER_RUN) {
  // As leis com atividade mais recente primeiro: são as que o site mostra.
  const docs = (await Initiative.find(
    { legislature: getLegislature(), typeCode: { $in: LAW_TYPES }, textUrl: { $type: "string" } },
    { textUrl: 1, officialText: 1 },
  )
    .sort({ lastActivityAt: -1, _id: -1 })
    .lean()) as unknown as Candidate[];
  const pending = docs.filter(needsExtraction);
  const batch = pending.slice(0, limit);
  const stats = { found: 0, notFound: 0, errors: 0, remaining: pending.length - batch.length, stoppedEarly: 0 };
  let networkErrors = 0;

  for (const [i, doc] of batch.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const sourceKey = textKey(doc.textUrl);
    const base = { sourceUrl: doc.textUrl, sourceKey, version: TEXT_EXTRACTOR_VERSION, extractedAt: new Date() };
    try {
      const found = await fetchInitiativeObject(doc.textUrl);
      await Initiative.updateOne(
        { _id: doc._id },
        {
          $set: {
            officialText: found
              ? { ...base, status: "ok", article: found.article, heading: found.heading, text: found.text, attempts: 0 }
              : { ...base, status: "not-found", attempts: 0 },
          },
        },
      );
      if (found) stats.found++;
      else stats.notFound++;
      networkErrors = 0;
    } catch (err) {
      const message = describe(err);
      const transient = isTransient(err);
      const prev = doc.officialText;
      const sameDoc = prev?.status === "error" && prev.sourceKey === sourceKey && prev.version === TEXT_EXTRACTOR_VERSION;
      const attempts = (sameDoc ? (prev.attempts ?? 0) : 0) + (transient ? 0 : 1);
      // Campo a campo: um texto lido antes (heading, text, sourceUrl) fica até haver uma leitura nova.
      await Initiative.updateOne(
        { _id: doc._id },
        {
          $set: {
            "officialText.status": "error",
            "officialText.sourceKey": sourceKey,
            "officialText.version": TEXT_EXTRACTOR_VERSION,
            "officialText.attempts": attempts,
            "officialText.error": message,
            "officialText.extractedAt": base.extractedAt,
          },
        },
      );
      stats.errors++;
      log.warn(`iniciativa ${doc._id}: ${message}`);
      networkErrors = transient ? networkErrors + 1 : 0;
      if (networkErrors >= MAX_CONSECUTIVE_NETWORK_ERRORS) {
        stats.remaining += batch.length - i - 1;
        stats.stoppedEarly = 1;
        log.warn(`${networkErrors} falhas de rede seguidas: a AR não está a responder; continua na próxima execução`);
        break;
      }
    }
  }
  return stats;
}
