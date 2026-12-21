/**
 * API das autarquias: regulamentos e planos municipais (DR, 2.ª série, Parte H).
 *   GET /api/municipal                 lista (filtros: concelho, fase, categoria, q), mais recentes primeiro
 *   GET /api/municipal/open            consultas e períodos de participação a decorrer, a acabar primeiro
 *   GET /api/municipal/feed.xml        RSS (filtro: concelho)
 *   GET /api/municipal/:id             um ato, com o texto (?texto=0 sem ele) e as outras publicações do mesmo regulamento ou plano
 */
import {
  municipalityByCode,
  municipalPhaseLabel,
  normalizeSearch,
  MUNICIPAL_CATEGORIES,
  type MunicipalActDetailDTO,
  type MunicipalActSummaryDTO,
  type Paginated,
} from "@estadodalei/shared";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { MunicipalAct, type MunicipalActDoc } from "./models.js";

export const municipal = Router();

const PHASES = ["started", "consultation", "approved", "corrected", "other"] as const;
const SUMMARY_PROJECTION = { text: 0, participation: { sentence: 0 } } as const;
const SITE = "https://estadodalei.pt";

function cache(seconds: number) {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", `public, max-age=${seconds}`);
    next();
  };
}

function todayLisbon(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Doc = Partial<MunicipalActDoc> & { _id: string };

function toSummary(d: Doc, today = todayLisbon()): MunicipalActSummaryDTO {
  const p = d.participation;
  return {
    id: d._id,
    actType: d.actType ?? "",
    number: d.number ?? null,
    summary: d.summary ?? "",
    municipality: { code: d.municipalityCode ?? "", name: d.municipalityName ?? "", region: d.region ?? "" },
    date: d.date ?? "",
    category: d.category as MunicipalActSummaryDTO["category"],
    phase: d.phase as MunicipalActSummaryDTO["phase"],
    kind: (d.kind as MunicipalActSummaryDTO["kind"]) ?? null,
    participation:
      p?.endsAt && p.startsAt
        ? {
            days: p.days ?? 0,
            unit: (p.unit as "working" | "calendar") ?? "working",
            startsAt: p.startsAt,
            endsAt: p.endsAt,
            estimated: p.estimated ?? true,
            stage: (p.stage as "consultation" | "preventive") ?? "consultation",
            open: p.endsAt >= today,
          }
        : null,
    drUrl: d.drUrl ?? "",
  };
}

const concelho = z
  .string()
  .regex(/^\d{4}$/)
  .refine((c) => !!municipalityByCode(c), "concelho desconhecido");

const listQuery = z.object({
  concelho: concelho.optional(),
  phase: z.enum(PHASES).optional(),
  category: z.enum(["regulamento", "plano"]).optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

municipal.get("/", cache(60), async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Parâmetros inválidos", details: parsed.error.issues });
    return;
  }
  const { concelho: code, phase, category, q, page, pageSize } = parsed.data;
  const filter: Record<string, unknown> = {};
  if (code) filter.municipalityCode = code;
  if (phase) filter.phase = phase;
  if (category) filter.category = category;
  if (q) filter.summarySearch = { $regex: escapeRegex(normalizeSearch(q)) };
  const [docs, total] = await Promise.all([
    MunicipalAct.find(filter, SUMMARY_PROJECTION)
      .sort({ date: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    MunicipalAct.countDocuments(filter),
  ]);
  const today = todayLisbon();
  const body: Paginated<MunicipalActSummaryDTO> = { items: docs.map((d) => toSummary(d as Doc, today)), total, page, pageSize };
  res.json(body);
});

const openQuery = z.object({
  concelho: concelho.optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

municipal.get("/open", cache(60), async (req, res) => {
  const parsed = openQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Parâmetros inválidos", details: parsed.error.issues });
    return;
  }
  const today = todayLisbon();
  const filter: Record<string, unknown> = {
    phase: { $in: ["consultation", "started"] },
    "participation.endsAt": { $gte: today },
  };
  if (parsed.data.concelho) filter.municipalityCode = parsed.data.concelho;
  const { page, pageSize } = parsed.data;
  const [docs, total] = await Promise.all([
    MunicipalAct.find(filter, SUMMARY_PROJECTION)
      .sort({ "participation.endsAt": 1, _id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    MunicipalAct.countDocuments(filter),
  ]);
  const body: Paginated<MunicipalActSummaryDTO> = { items: docs.map((d) => toSummary(d as Doc, today)), total, page, pageSize };
  res.json(body);
});

// --- RSS ---------------------------------------------------------------------------------------

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

municipal.get("/feed.xml", cache(600), async (req, res) => {
  const parsed = z.object({ concelho: concelho.optional() }).safeParse(req.query);
  if (!parsed.success) {
    res.status(400).type("text/plain").send("concelho inválido");
    return;
  }
  const code = parsed.data.concelho;
  const m = code ? municipalityByCode(code) : undefined;
  const filter: Record<string, unknown> = code ? { municipalityCode: code } : {};
  const docs = await MunicipalAct.find(filter, SUMMARY_PROJECTION).sort({ date: -1, _id: -1 }).limit(50).lean();
  const today = todayLisbon();
  const title = m ? `Regulamentos e planos: ${m.name} | estadodalei.pt` : "Regulamentos e planos municipais | estadodalei.pt";
  const link = `${SITE}/autarquias${code ? `?concelho=${code}` : ""}`;
  const items = docs
    .map((d) => {
      const s = toSummary(d as Doc, today);
      const label = municipalPhaseLabel(s.phase, s.kind, s.participation?.open ?? false);
      const deadline = s.participation?.open ? ` Prazo para participar: até ${formatDate(s.participation.endsAt)}${s.participation.estimated ? " (estimativa)" : ""}.` : "";
      return `    <item>
      <title>${xml(`${s.municipality.name}: ${s.summary}`)}</title>
      <link>${SITE}/autarquias/${s.id}</link>
      <guid isPermaLink="false">dr-${s.id}</guid>
      <pubDate>${new Date(`${s.date}T08:00:00Z`).toUTCString()}</pubDate>
      <category>${xml(MUNICIPAL_CATEGORIES[s.category])}</category>
      <description>${xml(`${label}. ${s.actType}${s.number ? ` n.º ${s.number}` : ""}, Diário da República de ${formatDate(s.date)}.${deadline}`)}</description>
    </item>`;
    })
    .join("\n");
  res.type("application/rss+xml; charset=utf-8").send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xml(title)}</title>
    <link>${xml(link)}</link>
    <description>Regulamentos e planos municipais publicados no Diário da República, com as consultas públicas.</description>
    <language>pt-PT</language>
${items}
  </channel>
</rss>
`);
});

function formatDate(iso: string): string {
  const [y, mo, d] = iso.split("-");
  return `${d}/${mo}/${y}`;
}

// --- Um ato ------------------------------------------------------------------------------------

municipal.get("/:id", cache(60), async (req, res) => {
  const id = String(req.params.id ?? "");
  if (!/^\d{1,15}$/.test(id)) {
    res.status(400).json({ error: "id inválido" });
    return;
  }
  // ?texto=0: sem o texto integral (a janela das listas não o mostra).
  const withText = req.query.texto !== "0";
  const doc = (await MunicipalAct.findById(id, withText ? {} : { text: 0 }).lean()) as Doc | null;
  if (!doc) {
    res.status(404).json({ error: "Não encontrado" });
    return;
  }
  const today = todayLisbon();
  const related = doc.subjectKey
    ? ((await MunicipalAct.find({ subjectKey: doc.subjectKey, _id: { $ne: doc._id } }, SUMMARY_PROJECTION)
        .sort({ date: 1, _id: 1 })
        .limit(20)
        .lean()) as Doc[])
    : [];
  const body: MunicipalActDetailDTO = {
    ...toSummary(doc, today),
    title: doc.title ?? null,
    issuer: doc.issuer ?? null,
    subject: doc.subject ?? null,
    participationSentence: doc.participation?.sentence ?? null,
    contactEmail: doc.contactEmail ?? null,
    projectUrl: doc.projectUrl ?? null,
    deliberations: (doc.deliberations ?? []).map((x) => ({ body: x.body as "camara" | "assembleia", date: x.date ?? "" })),
    text: doc.text ?? null,
    pdfUrl: doc.pdfUrl ?? null,
    related: related.map((r) => toSummary(r, today)),
  };
  res.json(body);
});
