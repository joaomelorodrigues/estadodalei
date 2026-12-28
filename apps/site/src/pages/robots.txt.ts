import type { APIRoute } from "astro";

const body = `User-agent: *
Allow: /
Disallow: /api/
Allow: /api/municipal/feed.xml

Sitemap: https://estadodalei.pt/sitemap.xml
`;

export const GET: APIRoute = () =>
  new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
