/**
 * Passo "municipal": regulamentos e planos das câmaras municipais, a partir do Diário da República
 * (2.ª série, Parte H).
 *
 * 1. Lista os atos das edições da 2.ª série, dia a dia, pela API do site do DR (sources/drApi.ts).
 *    Na primeira vez lê MUNICIPAL_BACKFILL_DAYS para trás; depois, desde o último dia lido, sempre
 *    com os últimos dias outra vez (os suplementos podem sair mais tarde).
 *    Se a API do DR falhar, usa o RSS da Parte H (só os atos do dia, sem texto).
 * 2. Fica só com os regulamentos e planos de municípios (sources/municipal.ts).
 * 3. Lê o texto integral de cada ato e guarda o PDF oficial no arquivo (rawStore), com uma pausa
 *    entre pedidos. Classifica a fase, o prazo da consulta, o contacto e as deliberações.
 */
import { MUNICIPALITIES, municipalityFromIssuer, normalizeSearch, type Municipality } from "@estadodalei/shared";
import { XMLParser } from "fast-xml-parser";
import { config } from "../config.js";
import { logger } from "../logger.js";
import { MunicipalAct, Setting } from "../models.js";
import { putRaw } from "../rawStore.js";
import { parseDreTitle } from "../sources/dre.js";
import { drUrl, fetchActDetail, fetchEditionActs, fetchEditions, type DrListedAct } from "../sources/drApi.js";
import { fetchBytes, fetchText } from "../sources/http.js";
import {
  categorize,
  classifyMunicipalAct,
  isMunicipalIssuer,
  MUNICIPAL_RULES_VERSION,
  subjectKey,
  type MunicipalCategory,
} from "../sources/municipal.js";

const log = logger("autarquias");

const SCANNED_UNTIL = "municipal.scannedUntil";
/** Dias já lidos que voltam a ser lidos em cada execução (suplementos publicados mais tarde). */
const RESCAN_DAYS = 3;
/** Textos lidos por execução (cerca de 6 atos novos por dia útil). */
export const MUNICIPAL_DETAILS_PER_RUN = 200;
const MAX_ATTEMPTS = 3;
const PAUSE_MS = 400;
const MAX_PDF_BYTES = 100 * 1024 * 1024;
const PARTE_H_RSS = "https://files.diariodarepublica.pt/rss/serie2&parte=h-html.xml";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Data de hoje em Lisboa (YYYY-MM-DD). */
function todayLisbon(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

interface Candidate {
  id: string;
  actType: string;
  number: string | null;
  title: string;
  summary: string;
  issuer: string;
  municipality: Municipality;
  category: MunicipalCategory;
  date: string;
  editionId: string | null;
  path: string;
}

function toCandidate(act: DrListedAct, date: string, editionId: string | null): Candidate | null {
  if (!isMunicipalIssuer(act.issuer)) return null;
  const municipality = municipalityFromIssuer(act.issuer);
  const category = categorize(act.summary, act.title);
  if (!municipality || !category) return null;
  return {
    id: act.id,
    actType: act.actType,
    number: act.number || null,
    title: act.title,
    summary: act.summary,
    issuer: act.issuer,
    municipality,
    category,
    date,
    editionId,
    path: act.path,
  };
}

/** Guarda os dados da lista; a fase pelo sumário fica até haver texto. */
async function saveCandidates(candidates: Candidate[]): Promise<number> {
  if (!candidates.length) return 0;
  const res = await MunicipalAct.bulkWrite(
    candidates.map((c) => {
      const classification = classifyMunicipalAct({ summary: c.summary, actType: c.actType, category: c.category, date: c.date }, null);
      return {
        updateOne: {
          filter: { _id: c.id },
          update: {
            $set: {
              actType: c.actType,
              number: c.number,
              title: c.title,
              summary: c.summary,
              summarySearch: normalizeSearch(`${c.summary} ${c.municipality.name}`),
              issuer: c.issuer,
              municipalityCode: c.municipality.code,
              municipalityName: c.municipality.name,
              region: c.municipality.region,
              date: c.date,
              drPath: c.path,
              drUrl: drUrl(c.path),
              category: c.category,
              subject: classification.subject,
              subjectKey: subjectKey(c.municipality.code, classification.subject),
              kind: classification.kind,
              ...(c.editionId ? { editionId: c.editionId } : {}),
            },
            // A fase só vem da lista enquanto o texto não foi lido.
            $setOnInsert: { phase: classification.phase, textStatus: "pending", textAttempts: 0 },
          },
          upsert: true,
        },
      };
    }),
    { ordered: false },
  );
  return res.upsertedCount;
}

// --- 1. Listar -------------------------------------------------------------------------------------

async function scanDate(date: string): Promise<{ editions: number; candidates: Candidate[] }> {
  const editions = (await fetchEditions(date)).filter((e) => e.serie === "II");
  const candidates: Candidate[] = [];
  for (const edition of editions) {
    for (const act of await fetchEditionActs(edition.id)) {
      const c = toCandidate(act, date, edition.id);
      if (c) candidates.push(c);
    }
    await sleep(PAUSE_MS);
  }
  return { editions: editions.length, candidates };
}

/** Reserva: o RSS da Parte H (só os atos do dia). O emissor vem colado ao sumário. */
async function scanRss(): Promise<Candidate[]> {
  const xml = await fetchText(PARTE_H_RSS, { accept: "application/rss+xml, application/xml, text/xml" });
  const doc = new XMLParser({ ignoreAttributes: true, trimValues: true }).parse(xml) as {
    rss?: { channel?: { item?: unknown } };
  };
  const raw = doc.rss?.channel?.item;
  const items = (Array.isArray(raw) ? raw : raw ? [raw] : []) as { title?: string; description?: string | { "#text"?: string }; link?: string }[];
  const byLength = [...MUNICIPALITIES].sort((a, b) => b.name.length - a.name.length);
  const candidates: Candidate[] = [];
  for (const item of items) {
    const link = String(item.link ?? "").trim();
    const title = String(item.title ?? "").replace(/\s+/g, " ").trim();
    const description = (typeof item.description === "string" ? item.description : (item.description?.["#text"] ?? "")).replace(/\s+/g, " ").trim();
    const prefix = /^(Munic[íi]pio|C[âa]mara Municipal|Assembleia Municipal) (?:d[aeo]s? )?/i.exec(description);
    if (!prefix || !link) continue;
    const rest = description.slice(prefix[0].length);
    const municipality = byLength.find((m) => normalizeSearch(rest).startsWith(normalizeSearch(m.name)));
    if (!municipality) continue;
    const summary = rest.slice(municipality.name.length).trim();
    const parsed = parseDreTitle(title);
    const path = new URL(link).pathname;
    const id = /-(\d+)\/?$/.exec(path)?.[1];
    const category = categorize(summary, title);
    if (!id || !category || !parsed.date) continue;
    candidates.push({
      id,
      actType: parsed.actType,
      number: parsed.number,
      title: parsed.heading,
      summary,
      issuer: description.slice(0, prefix[0].length + municipality.name.length).trim(),
      municipality,
      category,
      date: parsed.date,
      editionId: null,
      path,
    });
  }
  return candidates;
}

// --- 2. Ler o texto e classificar -----------------------------------------------------------------

interface PendingAct {
  _id: string;
  drPath: string;
  summary: string;
  actType: string;
  category: MunicipalCategory;
  date: string;
  municipalityCode: string;
  text?: string | null;
  textAttempts?: number;
  raw?: { key?: string } | null;
}

async function readTexts(limit: number) {
  const stats = { texts: 0, pdfs: 0, errors: 0, reclassified: 0, remaining: 0 };

  // Regras novas: classificar outra vez os que já têm texto, sem voltar a pedir nada ao DR.
  const outdated = (await MunicipalAct.find(
    { textStatus: "ok", rulesVersion: { $ne: MUNICIPAL_RULES_VERSION } },
    { summary: 1, actType: 1, category: 1, date: 1, text: 1, municipalityCode: 1 },
  ).lean()) as unknown as PendingAct[];
  for (const act of outdated) {
    await MunicipalAct.updateOne({ _id: act._id }, { $set: classificationFields(act, act.text ?? "") });
    stats.reclassified++;
  }

  const filter: Record<string, unknown> = {
    $or: [{ textStatus: "pending" }, { textStatus: "error", textAttempts: { $lt: MAX_ATTEMPTS } }],
  };
  const pending = (await MunicipalAct.find(filter, { drPath: 1, summary: 1, actType: 1, category: 1, date: 1, municipalityCode: 1, textAttempts: 1, raw: 1 })
    .sort({ date: -1 })
    .limit(limit)
    .lean()) as unknown as PendingAct[];
  stats.remaining = Math.max(0, (await MunicipalAct.countDocuments(filter)) - pending.length);

  let consecutiveErrors = 0;
  for (const act of pending) {
    try {
      const detail = await fetchActDetail(act.drPath);
      const set: Record<string, unknown> = {
        text: detail.text,
        pdfUrl: detail.pdfUrl,
        textStatus: "ok",
        textError: null,
        textFetchedAt: new Date(),
        ...classificationFields(act, detail.text),
      };
      if (detail.pdfUrl && !act.raw?.key) {
        try {
          const bytes = await fetchBytes(detail.pdfUrl, { maxBytes: MAX_PDF_BYTES, accept: "application/pdf" });
          const stored = await putRaw(bytes, "pdf");
          set.raw = { key: stored.key, sha256: stored.sha256, size: stored.size, fetchedAt: new Date() };
          stats.pdfs++;
        } catch (err) {
          // Sem PDF o ato continua útil: o texto já está guardado. Tenta-se outra vez noutro dia.
          log.warn(`PDF de ${act._id} não guardado: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      await MunicipalAct.updateOne({ _id: act._id }, { $set: set });
      stats.texts++;
      consecutiveErrors = 0;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await MunicipalAct.updateOne({ _id: act._id }, { $set: { textStatus: "error", textError: message }, $inc: { textAttempts: 1 } });
      stats.errors++;
      if (++consecutiveErrors >= 5) {
        log.warn(`a parar a leitura dos textos: ${consecutiveErrors} erros seguidos (último: ${message})`);
        break;
      }
    }
    await sleep(PAUSE_MS);
  }
  return stats;
}

function classificationFields(act: PendingAct, text: string) {
  const c = classifyMunicipalAct({ summary: act.summary, actType: act.actType, category: act.category, date: act.date }, text);
  return {
    phase: c.phase,
    kind: c.kind,
    subject: c.subject,
    subjectKey: subjectKey(act.municipalityCode, c.subject),
    participation: c.participation,
    contactEmail: c.contactEmail,
    projectUrl: c.projectUrl,
    deliberations: c.deliberations,
    rulesVersion: MUNICIPAL_RULES_VERSION,
  };
}

/** Pede o PDF dos atos que já têm texto mas cujo PDF falhou antes. */
async function retryPdfs(limit: number): Promise<number> {
  const missing = await MunicipalAct.find({ textStatus: "ok", pdfUrl: { $type: "string" }, "raw.key": { $exists: false } }, { pdfUrl: 1 })
    .sort({ date: -1 })
    .limit(limit)
    .lean();
  let saved = 0;
  for (const act of missing) {
    try {
      const bytes = await fetchBytes(act.pdfUrl!, { maxBytes: MAX_PDF_BYTES, accept: "application/pdf" });
      const stored = await putRaw(bytes, "pdf");
      await MunicipalAct.updateOne({ _id: act._id }, { $set: { raw: { key: stored.key, sha256: stored.sha256, size: stored.size, fetchedAt: new Date() } } });
      saved++;
    } catch {
      // Fica para a próxima execução.
    }
    await sleep(PAUSE_MS);
  }
  return saved;
}

// --- Execução --------------------------------------------------------------------------------------

export interface MunicipalSyncOptions {
  /** Ler estes dias para trás em vez de continuar do último dia lido (ex.: pnpm municipal --days 365). */
  days?: number;
  detailsLimit?: number;
}

export async function syncMunicipalActs(opts: MunicipalSyncOptions = {}) {
  const today = todayLisbon();
  const saved = (await Setting.findById(SCANNED_UNTIL).lean())?.value as string | undefined;
  const from = opts.days
    ? addDays(today, -(opts.days - 1))
    : saved
      ? addDays(saved, -RESCAN_DAYS)
      : addDays(today, -(config.MUNICIPAL_BACKFILL_DAYS - 1));

  const scan = { days: 0, editions: 0, found: 0, new: 0, rssFallback: 0 };
  let provider: "dre-api" | "dre-rss" = "dre-api";
  let fallbackReason: string | null = null;

  try {
    for (let date = from; date <= today; date = addDays(date, 1)) {
      const { editions, candidates } = await scanDate(date);
      scan.days++;
      scan.editions += editions;
      scan.found += candidates.length;
      scan.new += await saveCandidates(candidates);
      // Guardar o progresso dia a dia: uma falha a meio não obriga a recomeçar.
      if (date > (saved ?? "")) await Setting.updateOne({ _id: SCANNED_UNTIL }, { $set: { value: date } }, { upsert: true });
    }
  } catch (err) {
    fallbackReason = err instanceof Error ? err.message : String(err);
    log.warn(`API do DR falhou (${fallbackReason}); a usar o RSS da Parte H`);
    provider = "dre-rss";
    const candidates = await scanRss();
    scan.rssFallback = 1;
    scan.found += candidates.length;
    scan.new += await saveCandidates(candidates);
  }

  const texts = await readTexts(opts.detailsLimit ?? MUNICIPAL_DETAILS_PER_RUN);
  const stats: Record<string, number> = { ...scan, ...texts, pdfsRetried: await retryPdfs(20) };
  return { provider, stats, dataAsOf: today, fallbackReason };
}
