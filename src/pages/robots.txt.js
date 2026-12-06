// Takes effect once the site is on its own domain.
export const GET = ctx => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/'), ctx.site))}\n`);
