// Collects new astronomy stories from official observatory feeds into src/data/news-feed.json,
// and their pictures into public/images/remote/news/. Runs on GitHub every day.
// A feed that is down is skipped: the stories already saved stay.
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'src/data/news-feed.json', PICS = 'public/images/remote/news', KEEP = 30;
const CC = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };
// "pictures": the feed's pictures are CC BY, with the credit on the picture's own page.
// "only": keep items filed under one of these categories.
const FEEDS = [
  { name: 'ESO', feed: 'https://www.eso.org/public/news/feed/', host: 'eso.org', licence: CC, pictures: 'https://www.eso.org/public/images/' },
  { name: 'ESA/Webb', feed: 'https://esawebb.org/news/feed/', host: 'esawebb.org', licence: CC, pictures: 'https://esawebb.org/images/' },
  { name: 'ESA/Hubble', feed: 'https://esahubble.org/news/feed/', host: 'esahubble.org', licence: CC, pictures: 'https://esahubble.org/images/' },
  { name: 'NOIRLab', feed: 'https://noirlab.edu/public/news/feed/', host: 'noirlab.edu', licence: CC, pictures: 'https://noirlab.edu/public/images/' },
  { name: 'NASA', feed: 'https://science.nasa.gov/feed/', host: 'nasa.gov', only: /astrophysics|hubble|webb|roman space|chandra|galax|\bstars?\b|nebula|black hole|supernova|exoplanet|the universe/i },
  { name: 'SDSS', feed: 'https://www.sdss.org/feed/', host: 'sdss.org', headlineOnly: true },
];

const get = async (u, kind = 'text') => {
  const r = await fetch(u, { headers: { 'User-Agent': 'personal-website-build' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return kind === 'text' ? r.text() : { type: r.headers.get('content-type') || '', data: Buffer.from(await r.arrayBuffer()) };
};
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' };
const decode = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
// plain text: markup may itself be escaped inside the feed, so unescape, strip, unescape
const plain = s => decode(decode(s.replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1').trim();
const tag = (x, t) => (x.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`)) || [, ''])[1];
const safe = (u, host) => {
  try {
    const x = new URL(decode(u.trim())); x.protocol = 'https:';
    return x.hostname === host || x.hostname.endsWith('.' + host) ? x.href : null;
  } catch { return null; }
};

const items = new Map((fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : []).map(i => [i.id, i]));
for (const f of FEEDS) {
  try {
    const list = (await get(f.feed)).match(/<item\b[\s\S]*?<\/item>/g) || [];
    if (!list.length) throw new Error('no stories in the feed');
    for (const x of list) {
      const raw = plain(tag(x, 'title')), link = safe(tag(x, 'link'), f.host), when = new Date(plain(tag(x, 'pubDate')));
      if (!raw || !link || isNaN(when) || when > Date.now() + 864e5) continue;
      if (/^(APOD|Sols? \d)|^Organi[sz]ation Release:/i.test(raw)) continue;
      if (f.only && !(x.match(/<category\b[\s\S]*?<\/category>/g) || []).some(c => f.only.test(plain(c)))) continue;
      const slug = new URL(link).pathname.split('/').filter(Boolean).pop()?.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
      const id = `${f.name.toLowerCase().replace(/\W+/g, '-')}-${slug}`;
      const title = raw.replace(/^(Science|Photo|Media|Mission|Press) Release:\s*/i, '');
      if (!slug || [...items.values()].some(o => o.id !== id && o.title.toLowerCase() === title.toLowerCase())) continue;
      const text = plain(tag(x, 'description')).replace(/\s*The post .* (first appeared|appeared first) on .*$/, '').replace(/\s*\[…\]$/, '…');
      const pic = f.pictures && safe((x.match(/<enclosure\b[^>]*\burl="([^"]+)"/) || [, ''])[1], f.host);
      items.set(id, { image: null, ...items.get(id), id, title, date: when.toISOString(), source: f.name, url: link,
        text: f.headlineOnly || text.length < 40 ? '' : text.slice(0, 1400), licence: f.licence || null, pic: pic || null, pictures: f.pictures });
    }
    console.log('read', f.name);
  } catch (e) { console.warn('skipped', f.name, '-', e.message); }
}

const list = [...items.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, KEEP);
fs.mkdirSync(PICS, { recursive: true });
for (const i of list) {
  const { pic, pictures } = i;
  delete i.pic; delete i.pictures;
  const picId = pic ? path.basename(new URL(pic).pathname).replace(/\.\w+$/, '') : '';
  try {
    if (pic && !i.image && /^[\w-]+$/.test(picId)) {
      const page = `${pictures}${picId}/`;
      const credit = plain(((await get(page)).match(/<div class="credit">([\s\S]*?)<\/div>/) || [, ''])[1]);
      // no credit, or someone else's copyright: leave the picture out
      if (credit && !/©|copyright|all rights/i.test(credit)) i.image = { src: `/images/remote/news/${picId}.jpg`, from: pic, page, credit: credit.slice(0, 400) };
    }
    if (i.image && !fs.existsSync('public' + i.image.src)) {
      const { type, data } = await get(i.image.from, 'file');
      if (type.startsWith('image/jpeg')) fs.writeFileSync('public' + i.image.src, data);
    }
  } catch (e) { console.warn('no picture for', i.id, '-', e.message); }
}
fs.writeFileSync(OUT, JSON.stringify(list, null, 1) + '\n');
console.log(list.length, 'stories saved');
