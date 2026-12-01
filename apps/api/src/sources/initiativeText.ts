/**
 * Texto oficial das iniciativas: o artigo 1.º ("Objeto") do texto entregue na AR.
 *
 * Quase todos os projetos e propostas de lei abrem o articulado com uma frase que diz o que
 * a lei faz ("A presente lei cria…"). É texto da própria iniciativa, citado tal como está:
 * não é reescrito nem resumido por nós. Guarda-se o artigo inteiro; a API só o encurta para
 * mostrar (shortenObject), por isso mudar a apresentação não obriga a voltar a ler os PDFs.
 *
 * O link "DOCX" da AR (IniLinkTexto) devolve um PDF. Lemo-lo com o pdf.js (via unpdf, JS puro).
 */
import { getDocumentProxy } from "unpdf";
import { fetchBytes } from "./http.js";

/** Sobe quando as regras de extração mudam, para voltar a extrair os textos já lidos. */
export const TEXT_EXTRACTOR_VERSION = 1;

const MAX_PDF_BYTES = 25 * 1024 * 1024;
/** O artigo 1.º vem depois da exposição de motivos; nas propostas do Governo pode ir longe. */
const MAX_PAGES = 80;
/** Guardado: o artigo inteiro até este tamanho (o objeto de uma lei raramente passa de 1500). */
const MAX_STORED_CHARS = 4000;
/** Mostrado: o suficiente para dizer o que a lei faz sem ocupar o ecrã todo. */
const MAX_SHOWN_CHARS = 450;

export interface InitiativeObject {
  /** "Artigo 1.º" ou "Artigo único". */
  article: string;
  /** Título do artigo, ex.: "Objeto". */
  heading: string | null;
  /** Texto do artigo inteiro, com os espaços normalizados. */
  text: string;
}

// --- PDF → texto do corpo ------------------------------------------------------------

interface Line {
  text: string;
}

const PAGE_NUMBER = /^(p[áa]g(ina)?\.?\s*)?\d{1,3}(\s*(de|\/)\s*\d{1,3})?$/i;

/**
 * Ligaduras. As do Unicode (ﬁ, ﬂ…) e as do Calibri que o Word exporta com o código errado
 * ("arƟgo", "Noơcias", "beneİcio", "hƩps"). Sem NFKC, que também trocaria o "º" de "n.º" por "o".
 */
const LIGATURES: Record<string, string> = {
  "\uFB00": "ff",
  "\uFB01": "fi",
  "\uFB02": "fl",
  "\uFB03": "ffi",
  "\uFB04": "ffl",
  "\uFB05": "st",
  "\uFB06": "st",
  Ɵ: "ti",
  ơ: "tí",
  İ: "fí",
  Ʃ: "tt",
};
const LIGATURE_RE = new RegExp(`[${Object.keys(LIGATURES).join("")}]`, "g");
const fixLigatures = (s: string) => s.replace(LIGATURE_RE, (c) => LIGATURES[c] ?? c);
/** Título de um artigo ("Artigo 3.º", "Artigo único"): nunca é cabeçalho nem rodapé. */
const ARTICLE_LINE = /^\s*(?:Artigo|ARTIGO|Art\.)\s*(?:\d|[úÚuU]nico|ÚNICO)/;
const normalizeEdge = (s: string) => s.replace(/\d+/g, "#").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Texto do corpo do documento, sem notas de rodapé, números de página e cabeçalhos repetidos
 * (papel timbrado dos grupos parlamentares ou da Presidência do Conselho de Ministros).
 * Só lê até a página em que `until` encontra o que procura.
 */
export async function pdfBodyText(bytes: Uint8Array, until: (text: string) => boolean): Promise<string> {
  const pdf = await getDocumentProxy(bytes, { verbosity: 0 });
  try {
    type Item = { str: string; size: number; eol: boolean };
    const pages: Item[][] = [];
    const sizes = new Map<number, number>();
    let text = "";

    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const items: Item[] = [];
      for (const it of content.items) {
        if (!("str" in it)) continue;
        // Altura da letra a partir da matriz de transformação (arredondada a meio ponto).
        const size = Math.round(Math.hypot(it.transform[2] ?? 0, it.transform[3] ?? 0) * 2) / 2;
        items.push({ str: fixLigatures(it.str), size, eol: it.hasEOL });
        if (it.str.trim()) sizes.set(size, (sizes.get(size) ?? 0) + it.str.length);
      }
      page.cleanup();
      pages.push(items);

      // Tamanho do corpo do texto: o mais usado até agora (por número de caracteres).
      const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      text = joinPages(pages.map((p) => toLines(p, body)));
      if (until(text)) break;
    }
    return text;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Agrupa os itens em linhas e deixa só as que têm texto do tamanho do corpo. */
function toLines(items: { str: string; size: number; eol: boolean }[], body: number): Line[] {
  const lines: Line[] = [];
  let current: typeof items = [];
  const flush = () => {
    const isBody = (i: (typeof items)[number]) => i.size >= body * 0.9 && i.str.trim() !== "";
    // Linhas só com letra pequena: notas de rodapé, cabeçalhos e rodapés.
    if (current.some(isBody)) {
      // Na mesma linha, a letra pequena só com algarismos é chamada de nota ("habitação5").
      const text = current
        .filter((i) => isBody(i) || !/^\s*\d+\s*$/.test(i.str))
        .map((i) => i.str)
        .join("");
      if (text.trim()) lines.push({ text: text.trim() });
    }
    current = [];
  };
  for (const it of items) {
    current.push(it);
    if (it.eol) flush();
  }
  flush();
  return lines;
}

/** Junta as páginas, tirando das margens os números de página e as linhas que se repetem. */
function joinPages(pages: Line[][]): string {
  const edgeCount = new Map<string, number>();
  for (const lines of pages) {
    const edges = new Set([...lines.slice(0, 2), ...lines.slice(-2)].map((l) => normalizeEdge(l.text)));
    for (const e of edges) edgeCount.set(e, (edgeCount.get(e) ?? 0) + 1);
  }
  const repeated = (l: Line) => pages.length >= 2 && (edgeCount.get(normalizeEdge(l.text)) ?? 0) >= Math.max(2, pages.length * 0.3);
  // Sem algarismos, "Artigo 1.º" no fundo de uma página e "Artigo 2.º" no topo de outra são iguais.
  const isEdgeNoise = (l: Line) => !ARTICLE_LINE.test(l.text) && (PAGE_NUMBER.test(l.text) || repeated(l));

  return pages
    .map((lines) => {
      let start = 0;
      let end = lines.length;
      while (start < end && start < 3 && isEdgeNoise(lines[start]!)) start++;
      while (end > start && lines.length - end < 3 && isEdgeNoise(lines[end - 1]!)) end--;
      return lines
        .slice(start, end)
        .map((l) => l.text)
        .join("\n");
    })
    .join("\n");
}

// --- Artigo 1.º ------------------------------------------------------------------------

const ARTICLE = (n: number) => new RegExp(`^\\s*(?:Artigo|ARTIGO|Art\\.)\\s*${n}\\s*\\.?\\s*[.ºo°]\\s*(.*)$`);
/** As leis com um só artigo usam "Artigo único" (ex.: mudar o nome de uma freguesia). */
const SINGLE_ARTICLE = /^\s*(?:Artigo|ARTIGO)\s+[úÚuU](?:nico|NICO)\b\s*(.*)$/;
/** O articulado começa depois desta frase; antes, a exposição de motivos pode citar outros "artigos 1.º". */
const ARTICULADO_START = /seguinte\s+(projeto|proposta)\s+de\s+lei/gi;
/** Depois do último artigo: data e local, assinaturas, aprovação em Conselho de Ministros. */
const SIGNATURES =
  /^\s*(Pal[áa]cio\s+de\s+S(ão|\.)\s*Bento\b|Assembleia\s+da\s+Rep[úu]blica,\s*\d|(Lisboa|Funchal|Ponta\s+Delgada|Horta),\s*\d|Visto\s+e\s+aprovado|Aprovad[oa]\s+em\s|(As|Os|A|O)(\/Os)?\s+(Deputad|Presidente\s+d[oa]\s+(Governo|Assembleia)))/;
const OBJECT_HEADING = /^\(?\s*(Obje(c)?to|Âmbito|Objetivo)/i;
const OBJECT_BODY = /presente\s+(lei|diploma|projeto|proposta)|Fica\s+o\s+Governo\s+autorizad|\ba\s+lei\s+(procede|cria|estabelece|altera|aprova)/i;
const AMENDMENT = /passa(m)?\s+a\s+ter\s+a\s+seguinte\s+reda/i;

/** Uma linha curta, sem pontuação final, seguida de uma linha que começa uma frase: título do artigo. */
function isHeadingLine(line: string, next: string | undefined): boolean {
  const l = line.trim();
  return l.length > 0 && l.length <= 100 && !/[.,;:]$/.test(l) && !OBJECT_BODY.test(l) && /^\s*[A-ZÀ-Ú0-9(«"]/.test(next ?? "");
}

interface ArticleOne {
  article: string;
  heading: string | null;
  raw: string;
  /** O artigo seguinte ou as assinaturas já apareceram (não é preciso ler mais páginas). */
  complete: boolean;
}

/** Localiza o artigo 1.º (ou o artigo único) no texto do documento. */
function locateArticleOne(text: string): ArticleOne | null {
  let from = 0;
  for (const m of text.matchAll(ARTICULADO_START)) from = m.index;
  const lines = text.slice(from).split("\n");

  let match: RegExpExecArray | null = null;
  let article = "Artigo 1.º";
  const start = lines.findIndex((l) => {
    match = ARTICLE(1).exec(l);
    article = "Artigo 1.º";
    if (!match) {
      match = SINGLE_ARTICLE.exec(l);
      article = "Artigo único";
    }
    // "Artigo 1.º" seguido de texto em minúscula é uma citação dentro de uma frase.
    return match !== null && !/^[a-zà-ú]/.test(match[1] ?? "");
  });
  if (start === -1) return from > 0 ? locateArticleOne(text.slice(0, from)) : null;

  let heading: string | null = (match as RegExpExecArray | null)?.[1]?.replace(/^[\s\-–—.:]+/, "").trim() || null;
  let i = start + 1;
  if (!heading && i < lines.length && isHeadingLine(lines[i]!, lines[i + 1])) {
    heading = lines[i]!.trim();
    i++;
  }
  const body: string[] = [];
  for (; i < lines.length && !ARTICLE(2).test(lines[i]!) && !SIGNATURES.test(lines[i]!); i++) body.push(lines[i]!);
  return { article, heading, raw: body.join("\n"), complete: i < lines.length };
}

/** Encontra o artigo 1.º no texto do documento (null se não existir ou não disser o objeto). */
export function findObjectArticle(document: string): InitiativeObject | null {
  const found = locateArticleOne(document);
  if (!found || !found.raw.trim() || AMENDMENT.test(found.raw)) return null;
  const { article, heading, raw } = found;
  const clean = raw.replace(/-\n/g, "-").replace(/\s+/g, " ").trim();
  // Um artigo único é a lei inteira; um artigo 1.º só serve se disser o objeto da lei, no título
  // ou na parte que o site mostra (num "Conceito", o "presente lei" pode estar só no n.º 2).
  const isObject =
    article === "Artigo único" || (heading !== null && OBJECT_HEADING.test(heading)) || OBJECT_BODY.test(shortenObject(clean));
  if (!isObject) return null;
  const text = clean.length > MAX_STORED_CHARS ? clean.slice(0, clean.lastIndexOf(" ", MAX_STORED_CHARS)) : clean;
  return { article, heading: heading?.replace(/^\((.*)\)$/, "$1").trim() || null, text };
}

/**
 * Para mostrar: fica com o n.º 1 quando o artigo tem vários números e corta textos longos com
 * "(…)", de preferência no fim de uma alínea ("; ") e não a meio de uma frase.
 */
export function shortenObject(text: string): string {
  let s = text.replace(/\s+/g, " ").trim();
  let cut = false;
  const numbered = /^1\s*[-–—.]\s+/.exec(s);
  if (numbered) {
    s = s.slice(numbered[0].length);
    const next = /\s2\s*[-–—.]\s+[A-ZÀ-Ú]/.exec(s);
    if (next) {
      s = s.slice(0, next.index).trim();
      cut = true;
    }
  }
  if (s.length > MAX_SHOWN_CHARS) {
    const item = s.lastIndexOf("; ", MAX_SHOWN_CHARS - 10);
    const end = item > MAX_SHOWN_CHARS * 0.5 ? item : s.lastIndexOf(" ", MAX_SHOWN_CHARS - 10);
    s = s.slice(0, end).replace(/[\s,;:]+$/, "");
    cut = true;
  }
  return cut ? `${s} (…)` : s;
}

/** Artigo 1.º de um PDF (null se não for encontrado). */
export async function objectFromPdf(bytes: Uint8Array): Promise<InitiativeObject | null> {
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw new Error("a resposta não é um PDF");
  // Ler só até ao fim do artigo 1.º (início do artigo 2.º), não o documento todo.
  return findObjectArticle(await pdfBodyText(bytes, (t) => locateArticleOne(t)?.complete === true));
}

/** Descarrega o texto de uma iniciativa e devolve o artigo 1.º (null se não for encontrado). */
export async function fetchInitiativeObject(url: string): Promise<InitiativeObject | null> {
  return objectFromPdf(await fetchBytes(url, { maxBytes: MAX_PDF_BYTES, timeoutMs: 90_000, accept: "application/pdf, */*;q=0.8" }));
}

/** Chave estável do documento (o nome do ficheiro), para detetar quando o texto muda. */
export function textKey(url: string): string {
  try {
    return new URL(url).searchParams.get("fich") ?? url;
  } catch {
    return url;
  }
}
