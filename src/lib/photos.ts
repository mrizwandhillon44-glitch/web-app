/**
 * Real product photos. Resolution order for every product (first match wins):
 *   1. products.image_url set by staff in Admin -> Products ("Photo URL")
 *   2. files you drop into  public/products/<CODE>.jpg  (+ optional <CODE>-2.jpg, <CODE>-3.jpg for the gallery)
 *   3. the photos from the original Maison Sole prototype, for the product types they actually show
 *      (heels, sneakers, tote and shoulder bags). Set PRODUCT_PHOTOS=off to disable.
 *   4. nothing -> the browser loads a keyword-matched real photo (see photoUrls.ts); a neutral placeholder only if that also fails.
 * Server-only (reads the file system).
 */
import fs from 'node:fs';
import path from 'node:path';
import { keylessSite } from './photoUrls';

const EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const DIR = () => path.join(process.cwd(), 'public', 'products');

let cache: { at: number; map: Map<string, string> } | null = null;
function localFiles(): Map<string, string> {
  if (cache && Date.now() - cache.at < 5000) return cache.map;
  const map = new Map<string, string>();
  try {
    for (const f of fs.readdirSync(DIR())) {
      const ext = path.extname(f).toLowerCase();
      if (EXT.has(ext)) map.set(path.basename(f, path.extname(f)).toLowerCase(), f);
    }
  } catch { /* folder missing: no local photos */ }
  cache = { at: Date.now(), map };
  return map;
}

export function _resetPhotoCache() { cache = null; }
const host = (id: string) => `https://sspark.genspark.ai/i/${id}?width=900`;
/** Photo sets taken from the original prototype (src: old data.js). Only sub-categories those photos truly depict. */
const PROTOTYPE: Record<string, string[]> = {
  heels: ['W4nonWde63PLdD1h', '1SSHV8h7RrBnFGqz', 'MqRaDN9gHFYo0fa9'],
  sneakers: ['FkWZcUGyrAK9Wafv', '6gSc8xFge3hA9UuO', 'Mnmmy4mAFAuMHVV0', 'n2QfvgLokdABRChN', 'J5xtA8fcRuOAg5hL', 'iksy07WZo3RNBTlL', 'FBPWPGfhOp0DiPhX', 'dlD4ABKVfa5dN6Lk'],
  tote: ['Y7aiOYXFw3pV5oie', 'OWVs8Wz6my8tmwX1', 'EkhSVyxWkxsG32PN'],
  shoulder: ['3pNYtIXkIGTwklFU', 'EkhSVyxWkxsG32PN', 'OWVs8Wz6my8tmwX1'],
};
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** Ordered gallery for a product (first = main photo). Empty array means "use the automatic keyword photo". */
export function photosFor(code: string, sub: string, dbUrl?: string | null): string[] {
  if (dbUrl) return [dbUrl];
  const files = localFiles();
  const base = code.toLowerCase();
  const local = [base, `${base}-2`, `${base}-3`].map((k) => files.get(k)).filter((f): f is string => !!f).map((f) => `/api/photo/${encodeURIComponent(f)}`);
  if (local.length) return local;
  if ((process.env.PRODUCT_PHOTOS ?? 'prototype').toLowerCase() === 'off') return [];
  const set = PROTOTYPE[sub];
  if (!set) return [];
  const start = hash(code) % set.length;
  return Array.from({ length: Math.min(3, set.length) }, (_, i) => host(set[(start + i) % set.length]));
}
export const photoFor = (code: string, sub: string, dbUrl?: string | null): string | null => photosFor(code, sub, dbUrl)[0] ?? null;

/** Storefront photo (hero, login panel, category tiles): downloaded file, else a prototype photo where one fits, else a real keyword photo (hero/auth) or null (tiles use the product-type photo). */
const SITE_DEFAULT: Record<string, string> = { 'cat-shoes': 'W4nonWde63PLdD1h', 'cat-handbags': 'Y7aiOYXFw3pV5oie' };
export function siteImage(key: string): string | null {
  const f = localFiles().get(`site-${key}`.toLowerCase());
  if (f) return `/api/photo/${encodeURIComponent(f)}`;
  if ((process.env.PRODUCT_PHOTOS ?? 'prototype').toLowerCase() !== 'off' && SITE_DEFAULT[key]) return host(SITE_DEFAULT[key]);
  return key === 'hero' || key === 'auth' ? keylessSite(key) : null;
}
