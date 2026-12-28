import type { APIRoute } from "astro";
import type { Paginated } from "@estadodalei/shared";
import { api, ApiError } from "@/lib/api";

const SITE = "https://estadodalei.pt";

interface SitemapEntry {
  id: string;
  lastmod: string | null;
}

interface SitemapDTO {
  initiatives: SitemapEntry[];
  municipal: SitemapEntry[];
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function lastmodTag(value: string | null | undefined): string {
  const day = value?.slice(0, 10);
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? `<lastmod>${day}</lastmod>` : "";
}

function urlTag(path: string, lastmod?: string | null): string {
  return `  <url><loc>${xmlEscape(`${SITE}${path}`)}</loc>${lastmodTag(lastmod)}</url>`;
}

async function paginateIds(path: string): Promise<SitemapEntry[]> {
  const items: SitemapEntry[] = [];
  let page = 1;
  let total = Infinity;
  while (items.length < total && page <= 200) {
    const sep = path.includes("?") ? "&" : "?";
    const body = await api<Paginated<{ id: string; lastActivityAt?: string | null; date?: string | null }>>(
      `${path}${sep}page=${page}&pageSize=50`,
    );
    total = body.total;
    for (const item of body.items) {
      items.push({ id: item.id, lastmod: item.lastActivityAt ?? item.date ?? null });
    }
    if (body.items.length === 0) break;
    page += 1;
  }
  return items;
}

async function loadSitemap(): Promise<SitemapDTO> {
  try {
    return await api<SitemapDTO>("/sitemap");
  } catch (err) {
    if (!(err instanceof ApiError) || (err.status !== 404 && err.status !== 400)) throw err;
    const [initiatives, municipal] = await Promise.all([
      paginateIds("/initiatives?type=todas"),
      paginateIds("/municipal"),
    ]);
    return { initiatives, municipal };
  }
}

export const GET: APIRoute = async () => {
  const data = await loadSitemap();
  const urls = [
    urlTag("/"),
    urlTag("/para-mim"),
    urlTag("/autarquias"),
    ...data.initiatives.map((item) => urlTag(`/leis/${item.id}`, item.lastmod)),
    ...data.municipal.map((item) => urlTag(`/autarquias/${item.id}`, item.lastmod)),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
