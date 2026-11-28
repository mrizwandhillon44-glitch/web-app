/**
 * npm run db:setup   - create the schema and load demo data (safe to repeat)
 * npm run db:reset   - wipe the Maison Sole tables and start again
 */
import fs from 'node:fs';
import path from 'node:path';
import { getRawDb, db } from '../src/lib/db';

for (const f of ['.env.local', '.env']) { // tsx does not read .env files: DATABASE_URL in .env.local is used
  try {
    for (const line of fs.readFileSync(path.join(process.cwd(), f), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#\r\n]*?)"?\s*$/);
      if (m && m[2] && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  } catch { /* not present */ }
}

const TABLES = ['promo_redemptions','error_logs','notifications','payment_events','return_items','returns','contact_attempts','order_status_history','order_items','orders',
  'order_counters','checkout_sessions','exchange_rates','promo_codes','wishlist','cart_items','stock_movements','variants','products','subcategories','categories','addresses','auth_tokens','users','settings'];

async function main() {
  const reset = process.argv.includes('--reset');
  if (reset) {
    if (process.env.DATABASE_URL) {
      const d = await getRawDb();
      for (const t of TABLES) await d.query(`drop table if exists public.${t} cascade`);
      console.log('Dropped Maison Sole tables.');
    } else {
      fs.rmSync(path.join(process.cwd(), '.data'), { recursive: true, force: true });
      console.log('Removed local database (.data).');
    }
  }
  const t0 = Date.now();
  const d = await db();
  const n = async (t: string) => (await d.query<{ n: number }>(`select count(*)::int n from ${t}`)).rows[0].n;
  console.log(`Database ready (${d.mode}) in ${Date.now() - t0} ms`);
  console.log({ products: await n('products'), variants: await n('variants'), users: await n('users'), orders: await n('orders'), promo_codes: await n('promo_codes') });
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
