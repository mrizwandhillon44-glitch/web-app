/**
 * Download free-to-use product photos for EVERY product in one go (Unsplash or Pexels free API key in .env.local).
 *   npm run images:fetch                      (uses the key in .env.local)
 *   npm run images:fetch -- --provider pexels  (with PEXELS_API_KEY)
 * Options:  --per 3 (1-3 photos per product)   --only MS-HL-001,MS-HL-002   --force (replace existing)   --dry-run (show search terms)
 * Note: the app also does this automatically on startup when a key is configured (set AUTO_PHOTOS=off to disable).
 */
import fs from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '../src/lib/catalogData';
import { fetchPhotos } from '../src/lib/photoFetch';

for (const f of ['.env.local', '.env']) { // tsx does not read .env files
  try {
    for (const line of fs.readFileSync(path.join(process.cwd(), f), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#\r\n]*?)"?\s*$/);
      if (m && m[2] && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  } catch { /* not present */ }
}
const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const provider = opt('provider') as 'unsplash' | 'pexels' | undefined;

(async () => {
  const r = await fetchPhotos(PRODUCTS.map((p) => ({ code: p.code, name: p.name, sub: p.sub, colours: p.colours })), {
    provider, per: opt('per') ? Number(opt('per')) : undefined, only: opt('only')?.split(',').map((s) => s.trim().toUpperCase()),
    force: args.includes('--force'), dry: args.includes('--dry-run'), log: console.log,
  });
  if (r.stopped) console.log(`\nStopped: ${r.stopped}. Re-run later; photos already saved are kept.`);
  if (!args.includes('--dry-run')) console.log(`\nDone: ${r.saved} products with photos, ${r.skipped} already had one, ${r.failed} failed. Refresh the shop.`);
})();
