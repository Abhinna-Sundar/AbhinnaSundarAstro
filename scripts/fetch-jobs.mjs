// Collects open PhD positions into src/data/jobs-feed.json: title, place, deadline and link only.
// Runs on GitHub every day. A site that is down keeps the openings already saved from it.
import fs from 'node:fs';
const OUT = 'src/data/jobs-feed.json';
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
const today = new Date().toISOString().slice(0, 10);

const get = async u => {
  const r = await fetch(u, { headers: { 'User-Agent': 'personal-website-build' }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.text();
};
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };
const plain = s => s.replace(/<[^>]*>/g, ' ').replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}).replace(/\s+/g, ' ').trim();
const ASTRO = /astro|cosmo|exoplanet|galax|stellar|\bstars?\b|planet|telescope|gravitational|black hole|universe/i;
const TLD = { uk: 'United Kingdom', de: 'Germany', fr: 'France', es: 'Spain', it: 'Italy', nl: 'Netherlands', be: 'Belgium', ch: 'Switzerland', at: 'Austria', se: 'Sweden', dk: 'Denmark', no: 'Norway', fi: 'Finland', gr: 'Greece', pl: 'Poland', cz: 'Czechia', pt: 'Portugal', ie: 'Ireland', hu: 'Hungary', ee: 'Estonia', il: 'Israel', cl: 'Chile', au: 'Australia', jp: 'Japan', cn: 'China', in: 'India', za: 'South Africa', ca: 'Canada', edu: 'United States' };

const SITES = {
  async EAS() {
    const s = await get('https://eas.unige.ch/jobs.jsp?type=phd');
    if (!s.includes('EAS Job Directory')) throw new Error('page has changed');
    return (s.match(/<table class="job"[\s\S]*?<\/table>/g) || []).flatMap(t => {
      const id = (t.match(/jobs\.jsp\?type=phd&(?:amp;)?id=(\d+)/) || [])[1];
      const deadline = (t.match(/Closing date:[^\d]*(\d{4}-\d\d-\d\d)/) || [])[1] || null;
      const title = plain((t.match(/class="title">([\s\S]*?)<\/td>/) || [, ''])[1]);
      const host = (t.match(/easMail\('[^']*','\s*([\w.-]+)/) || [, ''])[1].toLowerCase();
      return id && title ? [{ id: `eas-${id}`, title, org: '', host, place: TLD[host.split('.').pop()] || '', deadline, url: `https://eas.unige.ch/jobs.jsp?type=phd&id=${id}` }] : [];
    });
  },
  async INSPIRE() {
    const d = JSON.parse(await get('https://inspirehep.net/api/jobs?size=100&field_of_interest=astro-ph&rank=PHD&status=open&sort=mostrecent'));
    return d.hits.hits.map(h => [h.id, h.metadata]).filter(([id, m]) => /^\d+$/.test(id) && m.position && m.deadline_date && !m.ranks?.includes('UNDERGRADUATE')).map(([id, m]) => ({
      id: `inspire-${id}`, title: plain(m.position), org: (m.institutions || []).map(i => i.value.replace(/\s*\(.*\)$/, '')).slice(0, 2).join(' / '),
      place: (m.regions || []).join(', '), deadline: m.deadline_date, url: `https://inspirehep.net/jobs/${id}` }));
  },
  async 'ETH Zurich'() {
    const s = await get('https://jobs.ethz.ch/');
    const all = [...s.matchAll(/href="\/job\/view\/(\w+)"[^>]*aria-label="([^"]+)"/g)];
    if (!all.length) throw new Error('page has changed');
    return all.map(([, id, t]) => [id, plain(t)]).filter(([, t]) => /\bPhD\b|doctora/i.test(t) && !/post-?doc/i.test(t) && ASTRO.test(t))
      .map(([id, title]) => ({ id: `eth-${id}`, title, org: 'ETH Zurich', place: 'Switzerland', deadline: null, url: `https://jobs.ethz.ch/job/view/${id}` }));
  },
};

let list = [];
for (const [source, read] of Object.entries(SITES)) {
  try {
    const got = (await read()).map(j => ({ ...j, title: j.title.slice(0, 200), source }));
    list.push(...got); console.log(source, got.length);
  } catch (e) { console.warn('kept old list for', source, '-', e.message); list.push(...old.filter(j => j.source === source)); }
}
list = list.filter(j => !j.deadline || j.deadline >= today).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9') || a.id.localeCompare(b.id));
fs.writeFileSync(OUT, JSON.stringify(list, null, 1) + '\n');
console.log(list.length, 'openings saved');
