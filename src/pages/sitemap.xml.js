// The list of pages that search engines read. Give them <site address>/sitemap.xml
import { getCollection } from 'astro:content';
export async function GET(ctx) {
  const base = new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/'), ctx.site);
  const day = d => d.toISOString().slice(0, 10), today = day(new Date());
  const posts = await getCollection('blog', p => !p.data.draft), news = await getCollection('news', s => !s.data.draft);
  const pages = [
    ...['', 'about/', 'research/', 'projects/', 'writing/', 'travel/', 'contact/'].map(p => [p]),
    ['news/', today], ['opportunities/', today],
    ...posts.map(p => [`writing/${p.id}/`, day(p.data.date)]),
    ...news.map(s => [`news/${s.id}/`, day(s.data.date)]),
  ];
  const xml = pages.map(([p, d]) => `<url><loc>${new URL(p, base)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
}
