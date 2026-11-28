/**
 * Download product photos into public/products so they are served from your own site.
 *   npm run images:import -- photos.csv        (CSV with two columns: code,url   e.g.  MS-HL-001,https://example.com/shoe.jpg)
 *   npm run images:list                         (shows which products already have a local photo)
 * Use photos you own or are licensed to use. Needs normal internet access.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '../src/lib/catalogData';

const OUT = path.join(process.cwd(), 'public', 'products');
fs.mkdirSync(OUT, { recursive: true });
const have = () => new Set(fs.readdirSync(OUT).map((f) => path.basename(f, path.extname(f)).toLowerCase()));

async function main() {
  const arg = process.argv[2];
  if (!arg || arg === '--list') {
    const h = have();
    for (const p of PRODUCTS) console.log(`${h.has(p.code.toLowerCase()) ? '[x]' : '[ ]'} ${p.code}  ${p.name}  (${p.cat}/${p.sub})`);
    console.log(`\n${PRODUCTS.filter((p) => h.has(p.code.toLowerCase())).length}/${PRODUCTS.length} products have a local photo in public/products`);
    return;
  }
  const rows = fs.readFileSync(arg, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const known = new Set(PRODUCTS.map((p) => p.code.toUpperCase()));
  let ok = 0, fail = 0;
  for (const row of rows) {
    const [code, url] = row.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, ''));
    if (!code || !/^https:\/\//i.test(url ?? '')) { if (!/^code\b/i.test(row)) { console.log(`skip   ${row}`); } continue; }
    const base = code.toUpperCase().replace(/-(2|3)$/, '');
    if (!known.has(base)) { console.log(`skip   ${code} (no such product code)`); continue; }
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get('content-type') ?? '').toLowerCase();
      const ext = type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : type.includes('avif') ? '.avif' : type.includes('jpeg') || type.includes('jpg') ? '.jpg' : null;
      if (!ext) throw new Error(`not an image (${type || 'unknown type'})`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 2000) throw new Error('file too small to be a photo');
      fs.writeFileSync(path.join(OUT, `${code.toUpperCase()}${ext}`), buf);
      console.log(`saved  ${code}${ext}  (${Math.round(buf.length / 1024)} KB)`); ok++;
    } catch (e: any) { console.log(`FAILED ${code}: ${e.message}`); fail++; }
  }
  console.log(`\nDone: ${ok} saved, ${fail} failed. Refresh the site - local photos take priority over the built-in ones.`);
}
main();
