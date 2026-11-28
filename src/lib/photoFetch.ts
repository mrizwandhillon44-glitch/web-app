/**
 * Downloads free-to-use product photos (Unsplash or Pexels API) into public/products.
 * Used by the CLI (scripts/fetch-photos.ts) and automatically when the server starts (src/instrumentation.ts).
 * Server-only.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface PhotoProduct { code: string; name: string; sub: string; colours: string[]; query?: string; orientation?: 'portrait' | 'landscape' | 'square'; per?: number }
export interface FetchOpts { onSaved?: () => void; provider?: 'unsplash' | 'pexels'; key?: string; base?: string; per?: number; force?: boolean; dry?: boolean; only?: string[]; log?: (m: string) => void }
export interface FetchResult { saved: number; skipped: number; failed: number; stopped?: string }

const GENERIC: Record<string, string> = {
  heels: 'women high heel shoes', flats: 'women ballet flat shoes', sandals: 'women sandals', sneakers: 'women sneakers shoes', boots: 'women leather boots',
  'bridal-formal': 'bridal wedding shoes', tote: 'women tote handbag', clutch: 'evening clutch bag', shoulder: 'women shoulder handbag', crossbody: 'crossbody bag women',
  backpack: 'women backpack fashion', wallets: 'women leather wallet', belts: 'leather belt', sunglasses: 'women sunglasses', scarves: 'silk scarf fashion',
  jewellery: 'women jewellery', 'shoe-care': 'shoe care polish brush',
};
const COLOUR_OK = new Set(['black', 'white', 'red', 'brown', 'tan', 'nude', 'beige', 'navy', 'blue', 'pink', 'green', 'gold', 'silver', 'grey', 'burgundy', 'cream', 'ivory']);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dirOut = () => path.join(process.cwd(), 'public', 'products');
interface Hit { id: string; url: string; credit: string; link: string; ping?: string }

/** Hero / category / login-panel photos for the storefront (saved as site-<key>.jpg). */
export const SITE_IMAGES: PhotoProduct[] = [
  { code: 'site-hero', name: 'Hero', sub: '', colours: [], query: 'women fashion shoes boutique', orientation: 'landscape', per: 1 },
  { code: 'site-cat-shoes', name: 'Shoes', sub: '', colours: [], query: 'women shoes heels fashion', orientation: 'portrait', per: 1 },
  { code: 'site-cat-handbags', name: 'Handbags', sub: '', colours: [], query: 'women handbag fashion', orientation: 'portrait', per: 1 },
  { code: 'site-cat-accessories', name: 'Accessories', sub: '', colours: [], query: 'women accessories sunglasses jewellery', orientation: 'portrait', per: 1 },
  { code: 'site-auth', name: 'Account', sub: '', colours: [], query: 'woman shopping fashion store', orientation: 'portrait', per: 1 },
];

export function photoProvider(): { provider: 'unsplash' | 'pexels'; key: string } | null {
  if (process.env.UNSPLASH_ACCESS_KEY) return { provider: 'unsplash', key: process.env.UNSPLASH_ACCESS_KEY };
  if (process.env.PEXELS_API_KEY) return { provider: 'pexels', key: process.env.PEXELS_API_KEY };
  return null;
}

export function searchTerm(p: PhotoProduct): string {
  if (p.query) return p.query;
  const colour = p.colours.map((c) => c.toLowerCase()).find((c) => COLOUR_OK.has(c)) ?? '';
  return `${colour} ${GENERIC[p.sub] ?? p.name}`.trim();
}

export async function fetchPhotos(products: PhotoProduct[], o: FetchOpts = {}): Promise<FetchResult> {
  const log = o.log ?? (() => {});
  const auto = photoProvider();
  const provider = o.provider ?? auto?.provider ?? 'unsplash';
  const key = o.key ?? (provider === 'unsplash' ? process.env.UNSPLASH_ACCESS_KEY : process.env.PEXELS_API_KEY) ?? auto?.key;
  const base = o.base ?? process.env.PHOTO_API_BASE ?? (provider === 'unsplash' ? 'https://api.unsplash.com' : 'https://api.pexels.com');
  const perDefault = Math.min(3, Math.max(1, o.per ?? 1)); // 1 photo per product keeps the free Unsplash demo quota (50 requests/hour) enough for the whole catalogue
  let remaining = Infinity; const pings: string[] = [];
  const OUT = dirOut(); fs.mkdirSync(OUT, { recursive: true });
  const have = new Set(fs.readdirSync(OUT).map((f) => path.basename(f, path.extname(f)).toUpperCase()));
  const cache = new Map<string, Hit[]>(); const used = new Set<string>(); const credits: string[] = [];
  const res: FetchResult = { saved: 0, skipped: 0, failed: 0 };

  async function search(q: string, orient: 'portrait' | 'landscape' | 'square' = 'square'): Promise<Hit[]> {
    const ck = `${q}|${orient}`;
    if (cache.has(ck)) return cache.get(ck)!;
    let hits: Hit[];
    if (provider === 'unsplash') {
      const r = await fetch(`${base}/search/photos?query=${encodeURIComponent(q)}&per_page=30&orientation=${orient === 'square' ? 'squarish' : orient}`, { headers: { Authorization: `Client-ID ${key}` } });
      const rem = Number(r.headers.get('x-ratelimit-remaining')); if (Number.isFinite(rem) && r.headers.has('x-ratelimit-remaining')) remaining = rem;
      if (!r.ok) throw new Error(`Unsplash HTTP ${r.status}${r.status === 403 || r.status === 429 ? ' (hourly limit reached or key not allowed)' : ''}`);
      hits = ((await r.json()) as any).results.map((p: any) => ({ id: p.id, url: p.urls.regular, credit: p.user.name, link: p.links.html, ping: p.links.download_location }));
    } else {
      const r = await fetch(`${base}/v1/search?query=${encodeURIComponent(q)}&per_page=15&orientation=${orient}`, { headers: { Authorization: key! } });
      if (!r.ok) throw new Error(`Pexels HTTP ${r.status}${r.status === 401 ? ' (check PEXELS_API_KEY)' : ''}`);
      hits = ((await r.json()) as any).photos.map((p: any) => ({ id: String(p.id), url: p.src.large2x ?? p.src.large, credit: p.photographer, link: p.url }));
    }
    cache.set(ck, hits); await sleep(350); return hits;
  }

  for (const p of products) {
    if (o.only && !o.only.includes(p.code.toUpperCase())) continue;
    if (!o.force && have.has(p.code.toUpperCase())) { log(`have   ${p.code}`); res.skipped++; continue; }
    const q = searchTerm(p);
    if (o.dry) { log(`${p.code}  ${p.name}  ->  "${q}"`); continue; }
    if (!key) { res.stopped = 'no API key'; break; }
    try {
      const per = p.per ?? perDefault;
      const all = await search(q, p.orientation);
      let fresh = all.filter((h) => !used.has(h.id)).slice(0, per);
      if (!fresh.length) fresh = all.slice(0, 1);
      if (!fresh.length) { log(`none   ${p.code}  ("${q}")`); res.failed++; continue; }
      for (const [i, h] of fresh.entries()) {
        const r = await fetch(h.url); if (!r.ok) throw new Error(`download HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 2000) throw new Error('file too small');
        const name = `${p.code}${i ? `-${i + 1}` : ''}`;
        fs.writeFileSync(path.join(OUT, `${name}.jpg`), buf); used.add(h.id);
        if (h.ping) pings.push(h.ping);
        credits.push(`| ${name} | ${h.credit} | ${provider === 'unsplash' ? 'Unsplash' : 'Pexels'} | ${h.link} |`);
      }
      log(`saved  ${p.code}  ${fresh.length} photo(s)  "${q}"`); res.saved++; o.onSaved?.();
    } catch (e: any) {
      log(`FAILED ${p.code}: ${e.message}`); res.failed++;
      if (/HTTP (401|403|429)|fetch failed/.test(e.message)) { res.stopped = e.message; break; } // bad key, rate limit or no internet: stop, retry later
    }
    if (provider === 'unsplash' && remaining <= 2 && !o.dry) { res.stopped = 'Unsplash hourly limit reached (HTTP 429)'; break; }
  }
  // Unsplash asks apps to report downloads; do it last and only while quota is left so it never starves the photo searches.
  for (const u of pings) { if (remaining <= 3) break; const r = await fetch(u, { headers: { Authorization: `Client-ID ${key}` } }).catch(() => null); const rem = Number(r?.headers.get('x-ratelimit-remaining')); if (Number.isFinite(rem) && r?.headers.has('x-ratelimit-remaining')) remaining = rem; else remaining--; }
  if (credits.length) {
    const f = path.join(OUT, 'CREDITS.md');
    const head = fs.existsSync(f) ? '' : '# Photo credits\n\nPhotos downloaded automatically from Unsplash / Pexels. Please keep these credits (or show them on your About page).\n\n| File | Photographer | Source | Link |\n|---|---|---|---|\n';
    fs.appendFileSync(f, head + credits.join('\n') + '\n');
  }
  return res;
}

export interface PhotoStatus { state: 'idle' | 'running' | 'done' | 'error'; enabled: boolean; saved: number; total: number; message?: string; startedAt?: number }
const G = globalThis as unknown as { __msPhotoStatus?: PhotoStatus };
export function getPhotoStatus(): PhotoStatus {
  return (G.__msPhotoStatus ??= { state: 'idle', enabled: !!photoProvider() && (process.env.AUTO_PHOTOS ?? 'on').toLowerCase() !== 'off', saved: 0, total: 0 });
}

/** Starts the background download once per server run (and again after 30 min if it stopped early). Never throws. */
export function ensurePhotos(): PhotoStatus {
  const st = getPhotoStatus();
  if (!st.enabled || st.state === 'running') return st;
  if (st.startedAt && Date.now() - st.startedAt < (/limit|429|403/.test(st.message ?? '') ? 65 : 30) * 60 * 1000 && (st.state === 'done' || st.state === 'error')) return st;
  Object.assign(st, { state: 'running', saved: 0, total: 0, message: undefined, startedAt: Date.now() });
  void (async () => {
    try {
      const { db } = await import('./db');
      const d = await db();
      const rows = (await d.query<any>(
        `select p.code, p.name, s.slug sub, coalesce(array_agg(distinct v.colour) filter (where v.colour is not null), '{}') colours
         from products p join subcategories s on s.id = p.subcategory_id left join variants v on v.product_id = p.id
         where p.image_url is null group by p.id, s.slug order by p.id`)).rows;
      const list: PhotoProduct[] = [...SITE_IMAGES, ...rows.map((x) => ({ code: x.code, name: x.name, sub: x.sub, colours: [] }))]; // sub-category queries only: one search serves every product of that type
      st.total = list.length;
      const r = await fetchPhotos(list, { onSaved: () => { st.saved++; } });
      st.state = r.stopped ? 'error' : 'done'; st.message = r.stopped;
      if (r.saved || r.failed || r.stopped) console.log(`[photos] downloaded photos for ${r.saved} items${r.failed ? `, ${r.failed} failed` : ''}${r.stopped ? ` - stopped: ${r.stopped} (will retry later)` : ''}. Refresh the shop.`);
    } catch (e: any) { st.state = 'error'; st.message = String(e?.message ?? e); console.log(`[photos] skipped: ${st.message}`); }
  })();
  return st;
}
