/** Exchange-rate fallback (A4): live API down -> last stored rate for 72h, then UK checkout is paused. A failed fetch is not retried on every page render. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-fx-'));
process.env.PGLITE_DIR = path.join(tmp, 'db');
process.env.LOG_DIR = path.join(tmp, 'logs');
delete process.env.DATABASE_URL;

import { db } from '../src/lib/db';
import { getRate, _resetFxCooldown } from '../src/lib/fx';

const setAge = async (hours: number) => {
  const d = await db();
  await d.query(`delete from exchange_rates`);
  await d.query(`insert into exchange_rates(pkr_per_gbp, source, fetched_at) values (375, 'seed', now() - ($1 || ' hours')::interval)`, [String(hours)]);
};

describe('exchange-rate fallback', () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  beforeAll(async () => { await db(); });
  afterAll(() => { globalThis.fetch = realFetch; });
  const failing = () => { calls = 0; globalThis.fetch = (async () => { calls++; throw new Error('network down'); }) as any; _resetFxCooldown(); };

  it('fresh rate: no network call', async () => {
    await setAge(1); failing();
    const r = await getRate(); expect(r).toMatchObject({ usable: true, stale: false, rate: 375 }); expect(calls).toBe(0);
  });
  it('30h old + API down: uses stored rate (stale) and only tries the network once per cooldown', async () => {
    await setAge(30); failing();
    const a = await getRate(); const b = await getRate(); const c = await getRate();
    expect(a).toMatchObject({ usable: true, stale: true, rate: 375 }); expect(b.usable && c.usable).toBe(true);
    expect(calls).toBe(1);
  });
  it('100h old + API down: UK checkout is paused with a clear message', async () => {
    await setAge(100); failing();
    const r = await getRate(); expect(r.usable).toBe(false); expect(r.message).toMatch(/UK checkout is temporarily unavailable/);
  });
  it('API recovers: stores and uses the live rate', async () => {
    await setAge(100); calls = 0; _resetFxCooldown();
    globalThis.fetch = (async () => ({ ok: true, json: async () => ({ rates: { PKR: 390.5 } }) })) as any;
    const r = await getRate(); expect(r).toMatchObject({ usable: true, stale: false, rate: 390.5, source: 'live' });
  });
});
