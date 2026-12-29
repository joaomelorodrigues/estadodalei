/**
 * Regulamentos e planos municipais publicados no Diário da República (2.ª série, Parte H).
 *
 * Tudo por regras fixas sobre o texto oficial, sem modelos de linguagem:
 *  - que atos interessam (regulamentos e planos territoriais; não concursos, contratações, loteamentos);
 *  - a fase (início do procedimento, consulta pública, aprovado, retificação);
 *  - o período de participação (prazo, início e fim), o email para sugestões e as deliberações citadas.
 *
 * O fim do prazo é sempre uma estimativa: conta os dias úteis com os feriados nacionais, mas os
 * feriados municipais variam de concelho para concelho. Por isso guarda-se também a frase do edital.
 */
import { normalizeSearch } from "@estadodalei/shared";

/** Sobe quando as regras mudam: os atos já lidos voltam a ser classificados. */
export const MUNICIPAL_RULES_VERSION = 3;

export type MunicipalCategory = "regulamento" | "plano";
export type MunicipalPhase = "started" | "consultation" | "approved" | "corrected" | "other";
export type MunicipalKind = "new" | "amendment" | "revision" | "repeal";

// --- Que atos interessam ---------------------------------------------------------------------

const MUNICIPAL_ISSUER = /^(?:Munic[íi]pio|C[âa]mara Municipal|Assembleia Municipal)\b/i;

const PLAN = /plano diretor municipal|\bPDM\b|plano de urbaniza[çc][ãa]o|plano de pormenor|plano intermunicipal|plano de interven[çc][ãa]o em espa[çc]o r[úu]stico/i;
const REGULATION = /regulamento|c[óo]digo regulamentar|tabela (?:geral )?de taxas|taxas e (?:outras )?receitas|postura/i;
/** Atos sobre pessoal que por acaso citam um regulamento ou uma unidade "de Taxas". */
const STAFF = /procedimento concursal|recrutamento|contrato de trabalho|mobilidade intercategorias|consolida[çc][ãa]o da mobilidade|nomea[çc][ãa]o|designa[çc][ãa]o|dire[çc][ãa]o interm[ée]dia|ordena[çc][ãa]o final|\bj[úu]ri\b|cessa[çc][ãa]o/i;

export function isMunicipalIssuer(issuer: string): boolean {
  return MUNICIPAL_ISSUER.test(issuer.trim());
}

/** Categoria do ato, ou null se não for um regulamento nem um plano. */
export function categorize(summary: string, title = ""): MunicipalCategory | null {
  const text = `${summary} ${title}`;
  if (STAFF.test(summary)) return null;
  if (PLAN.test(text)) return "plano";
  if (REGULATION.test(text)) return "regulamento";
  return null;
}

// --- Fase e tipo de alteração ------------------------------------------------------------------

const CORRECTION = /^retifica|retifica[çc][ãa]o|corre[çc][ãa]o material/i;
const PREVENTIVE = /participa[çc][ãa]o (?:p[úu]blica )?preventiva|participa[çc][ãa]o procedimental|constitui[çc][ãa]o de interessados/i;
const CONSULTATION =
  /consulta p[úu]blica|discuss[ãa]o p[úu]blica|aprecia[çc][ãa]o p[úu]blica|audi[êe]ncia (?:p[úu]blica|de entidades|dos interessados)|^(?:projeto|proposta)\b|\b(?:submete|submiss[ãa]o)\b|torna p[úu]blico o projeto|aprova o projeto|^proposta d/i;
const STARTED =
  /in[íi]cio do procedimento|abertura do procedimento|decis[ãa]o de in[íi]cio|determina o in[íi]cio|reabertura do procedimento|rein[íi]cio|termos de refer[êe]ncia|prazo de elabora[çc][ãa]o|decis[ãa]o de elabora[çc][ãa]o/i;
const APPROVED =
  /^aprova|aprova[çc][ãa]o|^publica[çc][ãa]o|^regulamento|^c[óo]digo|^altera|altera[çc][ãa]o|revis[ãa]o|revoga|^(?:primeira|segunda|terceira|quarta|quinta|sexta|\d+\.ª)|tabela|normas provis[óo]rias|medidas preventivas/i;

export function phaseFromSummary(summary: string, actType: string): MunicipalPhase {
  if (/retifica/i.test(actType) || CORRECTION.test(summary)) return "corrected";
  if (PREVENTIVE.test(summary)) return "started";
  if (CONSULTATION.test(summary)) return "consultation";
  if (STARTED.test(summary)) return "started";
  if (/caducidade/i.test(summary)) return "other";
  if (/^regulamento/i.test(actType) || APPROVED.test(summary)) return "approved";
  return "other";
}

export function kindFromSummary(summary: string): MunicipalKind {
  if (/revoga/i.test(summary)) return "repeal";
  if (/revis[ãa]o/i.test(summary)) return "revision";
  if (/altera/i.test(summary)) return "amendment";
  return "new";
}

/**
 * Nome do regulamento ou plano, para juntar as várias publicações do mesmo instrumento
 * (projeto em consulta → aprovado → alterado). Só junta nomes iguais: na dúvida, ficam soltos.
 */
export function subjectOf(summary: string): string | null {
  const m =
    /((?:Regulamento|C[óo]digo Regulamentar|Plano Diretor Municipal|Plano de Urbaniza[çc][ãa]o|Plano de Pormenor|PDM)\b[^.;:―—–«»"“”()]*)/i.exec(
      summary,
    );
  if (!m?.[1]) return null;
  const name = m[1]
    .replace(/\s+n\.º\s*\d+\/\d{4}/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[,\s]+$/, "");
  return name.length >= 12 ? name : null;
}

export function subjectKey(municipalityCode: string, subject: string | null): string | null {
  if (!subject) return null;
  const key = normalizeSearch(subject)
    .replace(/^pdm\b/, "plano diretor municipal")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return `${municipalityCode}:${key}`;
}

// --- Texto do edital (preâmbulo) --------------------------------------------------------------------

/**
 * A parte do texto antes do articulado: é aí que o edital diz o prazo e para onde enviar sugestões.
 * O articulado (regulamento propriamente dito) tem outros prazos que não interessam.
 */
export function preamble(text: string): string {
  const cut = /\n\s*(?:Artigo 1\.?\s*º|Artigo primeiro|Nota justificativa|Pre[âa]mbulo|CAP[ÍI]TULO I\b)/i.exec(text);
  const head = cut && cut.index > 200 ? text.slice(0, cut.index) : text.slice(0, 4000);
  return head;
}

function sentences(text: string): string[] {
  // Primeiro os parágrafos (os títulos do edital não acabam em ponto), depois as frases.
  return text
    .split(/\n\s*\n|\n(?=[A-ZÀ-Ú])/)
    .flatMap((paragraph) =>
      paragraph
        .replace(/\s+/g, " ")
        // Não partir em abreviaturas comuns ("n.º", "art.", "Dec.").
        .split(/(?<!\bn\.º|\bart|\bArt|\bDec|\bn|\bal|\bp)\.\s+(?=[A-ZÀ-Ú0-9])/),
    )
    .map((s) => s.trim())
    .filter(Boolean);
}

// --- Período de participação ------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = {
  cinco: 5,
  dez: 10,
  quinze: 15,
  vinte: 20,
  "vinte e cinco": 25,
  trinta: 30,
  "trinta e cinco": 35,
  quarenta: 40,
  "quarenta e cinco": 45,
  sessenta: 60,
};
const ORDINAL_WORDS: Record<string, number> = {
  primeiro: 1,
  segundo: 2,
  terceiro: 3,
  quarto: 4,
  quinto: 5,
  sexto: 6,
  setimo: 7,
  oitavo: 8,
  nono: 9,
  decimo: 10,
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Frase sobre a participação que está a decorrer (não sobre uma consulta que já aconteceu). */
const PARTICIPATION_WORDS =
  /consulta p[úu]blica|discuss[ãa]o p[úu]blica|aprecia[çc][ãa]o p[úu]blica|inqu[ée]rito p[úu]blico|participa[çc][ãa]o|sugest|contribut|observa[çc][õo]es|audi[êe]ncia|interessados|para consulta/i;
const PAST =
  /(?:foi|foram|esteve|estiveram|tendo sido|tendo estado|havia sido)\s+(?:\S+\s+){0,8}?(?:submetid|sujeit|objeto|publicitad|colocad|abert|fixad|concedid)|decorreu|decorrido|ap[óo]s (?:a|o) (?:consulta|per[íi]odo|discuss)|findo o|terminado o|conclu[íi]d[oa] (?:a|o) (?:consulta|per[íi]odo|discuss)|n[ãa]o (?:foram|tendo sido) (?:apresentad|recebid)/i;
const DURATION = /(\d{1,3}|cinco|dez|quinze|vinte(?: e cinco)?|trinta(?: e cinco)?|quarenta(?: e cinco)?|sessenta)\s*(?:\([^)]{1,25}\)\s*)?dias(\s*\(?\s*(?:[úu]teis|seguidos|consecutivos|corridos|de calend[áa]rio)\s*\)?)?/i;

export interface Participation {
  days: number;
  /** "working": dias úteis (regra do Código do Procedimento Administrativo); "calendar": dias seguidos. */
  unit: "working" | "calendar";
  startsAt: string;
  endsAt: string;
  /** true quando o fim é calculado (feriados municipais não contados); false quando o edital dá as datas. */
  estimated: boolean;
  /** A frase do edital, tal como está. */
  sentence: string;
  /**
   * "consultation": consulta ou discussão pública de um projeto;
   * "preventive": participação no início do procedimento (sugestões antes de haver projeto).
   */
  stage: "consultation" | "preventive";
}

const PREVENTIVE_SENTENCE = /preventiva|procedimental|constitui[çc][ãa]o de interessados|constituir-se|in[íi]cio do procedimento|in[íi]cio dos procedimentos/i;

function stageOf(sentence: string): Participation["stage"] {
  return PREVENTIVE_SENTENCE.test(sentence) ? "preventive" : "consultation";
}

function parseNumber(s: string): number | null {
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  return NUMBER_WORDS[s.toLowerCase()] ?? null;
}

function parsePtDate(day: string, month: string, year: string): string | null {
  const m = MONTHS.indexOf(month.toLowerCase().replace("marco", "março"));
  if (m < 0) return null;
  return isoDate(new Date(Date.UTC(Number(year), m, Number(day))));
}

const PT_DATE = /(\d{1,2})(?:\.º)? de (janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?/gi;

/**
 * O edital: o preâmbulo e, quando o texto é longo, o fecho (alguns editais publicam o projeto
 * de regulamento no meio e só dizem o prazo no fim).
 */
function noticeSentences(text: string): string[] {
  const head = preamble(text);
  const tail = text.length > head.length + 3000 ? text.slice(-2500) : "";
  return [...sentences(head), ...sentences(tail)];
}

export function parseParticipation(text: string, publishedAt: string): Participation | null {
  const list = noticeSentences(text);
  for (const [i, sentence] of list.entries()) {
    // As palavras sobre a participação podem vir na frase seguinte ("Durante o referido prazo, podem os interessados…").
    if (!PARTICIPATION_WORDS.test(`${sentence} ${list[i + 1] ?? ""}`) || PAST.test(sentence)) continue;

    // 1) Datas explícitas: "de 5 de janeiro a 16 de fevereiro de 2027", "até 30 de janeiro de 2027".
    const range = /(?:entre|de)\s+(?:o dia\s+)?(\d{1,2}) de (\p{L}+)(?: de (\d{4}))?\s+(?:a|e|até)\s+(?:ao dia\s+|o dia\s+)?(\d{1,2}) de (\p{L}+) de (\d{4})/iu.exec(
      sentence,
    );
    // No mesmo mês: "de 5 a 30 de janeiro de 2027", "entre 5 e 30 de janeiro de 2027".
    const sameMonth = /(?:de\s+(?:o dia\s+)?(\d{1,2})\s+(?:a|até)|entre\s+(?:o dia\s+)?(\d{1,2})\s+e)\s+(?:ao dia\s+|o dia\s+)?(\d{1,2}) de (\p{L}+) de (\d{4})/iu.exec(
      sentence,
    );
    if (range || sameMonth) {
      const [startDay, startMonth, startYear, endDay, endMonth, endYear] = range
        ? range.slice(1)
        : [sameMonth![1] ?? sameMonth![2], sameMonth![4], undefined, sameMonth![3], sameMonth![4], sameMonth![5]];
      const endsAt = parsePtDate(endDay!, endMonth!, endYear!);
      let startsAt = parsePtDate(startDay!, startMonth!, startYear ?? endYear!);
      // "de 15 de dezembro a 20 de janeiro de 2027": o início é do ano anterior.
      if (!startYear && startsAt && endsAt && startsAt > endsAt) startsAt = parsePtDate(startDay!, startMonth!, String(Number(endYear) - 1));
      if (startsAt && endsAt && endsAt >= publishedAt) {
        return { days: workingDaysBetween(startsAt, endsAt), unit: "working", startsAt, endsAt, estimated: false, sentence, stage: stageOf(sentence) };
      }
    }
    const until = /at[ée] (?:ao dia |o dia |dia )?(\d{1,2}) de (\p{L}+) de (\d{4})/iu.exec(sentence);
    if (until) {
      const endsAt = parsePtDate(until[1]!, until[2]!, until[3]!);
      if (endsAt && endsAt >= publishedAt) {
        return {
          days: workingDaysBetween(nextDay(publishedAt), endsAt),
          unit: "working",
          startsAt: nextDay(publishedAt),
          endsAt,
          estimated: false,
          sentence,
          stage: stageOf(sentence),
        };
      }
    }

    // 2) Duração: "pelo prazo de 30 dias úteis a contar da publicação".
    const d = DURATION.exec(sentence);
    if (!d) continue;
    const days = parseNumber(d[1]!);
    if (!days || days < 5 || days > 120) continue;
    const unit = d[2] && /seguidos|consecutivos|corridos|calend/i.test(d[2]) ? "calendar" : "working";

    // Início: "a iniciar no 5.º dia útil", "a contar do quinto dia útil" (planos) ou o dia seguinte à publicação.
    let startsAt = nextWorkingDay(publishedAt);
    const nth = /(\d{1,2})\.?\s*º\s*dia [úu]til|(primeiro|segundo|terceiro|quarto|quinto|sexto|s[ée]timo|oitavo|nono|d[ée]cimo) dia [úu]til/i.exec(sentence);
    if (nth) {
      const n = nth[1] ? Number(nth[1]) : (ORDINAL_WORDS[normalizeSearch(nth[2]!)] ?? 1);
      startsAt = addWorkingDays(publishedAt, n);
    }
    const endsAt = unit === "working" ? addWorkingDays(startsAt, days - 1) : rollToWorkingDay(addDays(startsAt, days - 1));
    return { days, unit, startsAt, endsAt, estimated: true, sentence, stage: stageOf(sentence) };
  }
  return null;
}

// --- Contacto e endereço do projeto ----------------------------------------------------------------

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s,;)»"”]+/gi;
const CONTACT_WORDS = /sugest|contribut|participa|pron[úu]ncia|observa|dirigid|reclama|envi/i;

export function extractContact(text: string): { email: string | null; url: string | null } {
  const head = noticeSentences(text);
  const pick = (re: RegExp, prefer: RegExp): string | null => {
    let first: string | null = null;
    for (const s of head) {
      const found = s.match(re);
      if (!found?.length) continue;
      const value = found[0]!.replace(/[.\s]+$/, "");
      if (prefer.test(s)) return value;
      first ??= value;
    }
    return first;
  };
  const email = pick(EMAIL, CONTACT_WORDS)?.toLowerCase() ?? null;
  let url = pick(URL_RE, /dispon|consult|projeto|document/i);
  if (url && !/^https?:/i.test(url)) url = `https://${url}`;
  if (url) {
    try {
      url = new URL(url).toString();
    } catch {
      url = null;
    }
  }
  return { email, url };
}

// --- Deliberações citadas ---------------------------------------------------------------------------

export interface Deliberation {
  body: "camara" | "assembleia";
  date: string;
}

/** Reuniões de câmara e sessões da assembleia municipal citadas no edital, com a data. */
export function extractDeliberations(text: string, publishedAt: string): Deliberation[] {
  const found = new Map<string, Deliberation>();
  for (const s of sentences(preamble(text))) {
    if (!/delibera|aprovad|aprovou|reuni[ãa]o|sess[ãa]o/i.test(s)) continue;
    for (const m of s.matchAll(PT_DATE)) {
      const before = s.slice(Math.max(0, (m.index ?? 0) - 140), m.index);
      if (!/reuni[ãa]o|sess[ãa]o|delibera|aprovad/i.test(before)) continue;
      const year = m[3] ?? publishedAt.slice(0, 4);
      const date = parsePtDate(m[1]!, m[2]!, year);
      // Só deliberações recentes (até 2 anos antes): as mais antigas são de outros atos citados.
      if (!date || date > publishedAt || date < addDays(publishedAt, -730)) continue;
      const body: Deliberation["body"] = /assembleia municipal|sess[ãa]o|[óo]rg[ãa]o deliberativo/i.test(before) ? "assembleia" : "camara";
      // Só quando a frase fala de um órgão do município (evita datas de leis e de publicações).
      if (!/c[âa]mara|executivo|assembleia|[óo]rg[ãa]o/i.test(before)) continue;
      found.set(`${body}:${date}`, { body, date });
    }
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
}

// --- Dias úteis (feriados nacionais) -----------------------------------------------------------------

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}

function nextDay(date: string): string {
  return addDays(date, 1);
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDate(new Date(Date.UTC(year, month - 1, day)));
}

const holidayCache = new Map<number, Set<string>>();

/** Feriados nacionais obrigatórios (Código do Trabalho, art. 234.º). */
function holidays(year: number): Set<string> {
  let set = holidayCache.get(year);
  if (!set) {
    const e = easter(year);
    set = new Set([
      `${year}-01-01`,
      addDays(e, -2), // Sexta-feira Santa
      e,
      `${year}-04-25`,
      `${year}-05-01`,
      addDays(e, 60), // Corpo de Deus
      `${year}-06-10`,
      `${year}-08-15`,
      `${year}-10-05`,
      `${year}-11-01`,
      `${year}-12-01`,
      `${year}-12-08`,
      `${year}-12-25`,
    ]);
    holidayCache.set(year, set);
  }
  return set;
}

export function isWorkingDay(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6 && !holidays(Number(date.slice(0, 4))).has(date);
}

function nextWorkingDay(date: string): string {
  let d = nextDay(date);
  while (!isWorkingDay(d)) d = nextDay(d);
  return d;
}

function rollToWorkingDay(date: string): string {
  let d = date;
  while (!isWorkingDay(d)) d = nextDay(d);
  return d;
}

/** O n.º dia útil depois de `date` (n=1: o dia útil seguinte). Com n=0 devolve `date` (ou o dia útil seguinte). */
export function addWorkingDays(date: string, n: number): string {
  let d = rollToWorkingDay(date);
  for (let i = 0; i < n; i++) d = nextWorkingDay(d);
  return d;
}

function workingDaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = from; d <= to; d = nextDay(d)) if (isWorkingDay(d)) n++;
  return n;
}

// --- Tudo junto ---------------------------------------------------------------------------------------

export interface MunicipalClassification {
  category: MunicipalCategory;
  phase: MunicipalPhase;
  kind: MunicipalKind;
  subject: string | null;
  participation: Participation | null;
  contactEmail: string | null;
  projectUrl: string | null;
  deliberations: Deliberation[];
}

/**
 * Classifica um ato já reconhecido como regulamento ou plano. Sem texto, só pelo sumário;
 * com texto, acerta a fase (alguns sumários não dizem que o ato abre uma consulta) e lê o prazo.
 */
export function classifyMunicipalAct(
  act: { summary: string; actType: string; category: MunicipalCategory; date: string },
  text: string | null,
): MunicipalClassification {
  let phase = phaseFromSummary(act.summary, act.actType);
  let participation: Participation | null = null;
  let contact = { email: null as string | null, url: null as string | null };
  let deliberations: Deliberation[] = [];
  if (text) {
    participation = parseParticipation(text, act.date);
    if ((phase === "approved" || phase === "other") && participation) {
      phase = participation.stage === "preventive" ? "started" : "consultation";
    }
    if (phase !== "consultation" && phase !== "started") participation = null;
    contact = extractContact(text);
    deliberations = extractDeliberations(text, act.date);
  }
  return {
    category: act.category,
    phase,
    kind: kindFromSummary(act.summary),
    subject: subjectOf(act.summary),
    participation,
    contactEmail: contact.email,
    projectUrl: contact.url,
    deliberations,
  };
}
