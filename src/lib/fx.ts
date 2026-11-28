/**
 * Exchange rate (A4). Source of truth is a live API, refreshed at least every 24 hours.
 * If the API fails we use the last stored rate while it is under 72 hours old; otherwise UK checkout is disabled.
 */
import { db, type Queryable } from './db';
import { getRules } from './rules';
import { randomUUID } from 'node:crypto';
import { logError } from './logger';

export interface Rate { rate: number | null; fetchedAt: Date | null; source: string; stale: boolean; usable: boolean; message?: string }

async function fetchLive(): Promise<number> {
  const url = process.env.FX_API_URL || 'https://open.er-api.com/v6/latest/GBP';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`FX API responded ${res.status}`);
    const data: any = await res.json();
    const v = Number(data?.rates?.PKR);
    if (!Number.isFinite(v) || v < 50 || v > 5000) throw new Error('FX API returned an unusable PKR rate');
    return v;
  } finally { clearTimeout(t); }
}

/** Latest stored rate row: cached (production) for 30 s per instance; cleared whenever a rate is stored. */
type RateRow = { pkr_per_gbp: number; source: string; fetched_at: Date } | undefined;
const RATE_TTL = Number(process.env.FX_CACHE_MS ?? (process.env.NODE_ENV === 'production' ? 30000 : 0));
let rateMemo: { at: number; v: RateRow } | null = null;
async function latestRate(): Promise<RateRow> {
  if (RATE_TTL && rateMemo && Date.now() - rateMemo.at < RATE_TTL) return rateMemo.v;
  const d = await db();
  const v = (await d.query<{ pkr_per_gbp: number; source: string; fetched_at: Date }>(
    `select pkr_per_gbp, source, fetched_at from exchange_rates order by fetched_at desc, id desc limit 1`)).rows[0];
  if (RATE_TTL) rateMemo = { at: Date.now(), v };
  return v;
}

export async function storeRate(rate: number, source: string, q?: Queryable) {
  const d = q ?? (await db());
  rateMemo = null;
  await d.query(`insert into exchange_rates(pkr_per_gbp, source) values ($1, $2)`, [rate, source]);
}

/** After a failed live fetch, wait before trying again so a blocked/slow network does not stall every page render. */
const RETRY_AFTER_MS = 5 * 60 * 1000;
let lastFailAt = 0;
export function _resetFxCooldown() { lastFailAt = 0; }

export async function getRate(forceRefresh = false): Promise<Rate> {
  const [rules, latest] = await Promise.all([getRules(), latestRate()]);
  const ageH = latest ? (Date.now() - new Date(latest.fetched_at).getTime()) / 3.6e6 : Infinity;

  if (latest && !forceRefresh && ageH < rules.fxRefreshHours) {
    return { rate: latest.pkr_per_gbp, fetchedAt: new Date(latest.fetched_at), source: latest.source, stale: false, usable: true };
  }
  try {
    if (!forceRefresh && lastFailAt && Date.now() - lastFailAt < RETRY_AFTER_MS) throw new Error('FX live fetch skipped (recent failure, retrying later)');
    const live = await fetchLive();
    lastFailAt = 0;
    await storeRate(live, 'live');
    return { rate: live, fetchedAt: new Date(), source: 'live', stale: false, usable: true };
  } catch (e) {
    const skipped = lastFailAt && Date.now() - lastFailAt < RETRY_AFTER_MS && !forceRefresh;
    if (!skipped) { lastFailAt = Date.now(); await logError(e, { level: 'warn', route: 'fx.refresh', context: { ageHours: Math.round(ageH) } }); }
    if (latest && ageH < rules.fxMaxAgeHours) {
      return { rate: latest.pkr_per_gbp, fetchedAt: new Date(latest.fetched_at), source: latest.source, stale: true, usable: true,
        message: 'Live exchange rate unavailable - using the last stored rate.' };
    }
    return { rate: null, fetchedAt: latest ? new Date(latest.fetched_at) : null, source: latest?.source ?? 'none', stale: true, usable: false,
      message: 'UK checkout is temporarily unavailable because the exchange rate could not be refreshed. Please try again later.' };
  }
}

/** Lock the rate for the checkout session (A4: held for 30 minutes). */
export async function lockRate(userId: number, currency: 'PKR' | 'GBP') {
  const d = await db();
  const rules = await getRules();
  let rate: number | null = null;
  if (currency === 'GBP') {
    const r = await getRate();
    if (!r.usable || !r.rate) throw Object.assign(new Error(r.message ?? 'Exchange rate unavailable'), { fxUnavailable: true });
    rate = r.rate;
  }
  const id = randomUUID();
  await d.query(`delete from checkout_sessions where user_id = $1`, [userId]);
  await d.query(
    `insert into checkout_sessions(id, user_id, currency, pkr_per_gbp, expires_at) values ($1,$2,$3,$4, now() + ($5 || ' minutes')::interval)`,
    [id, userId, currency, rate, String(rules.rateLockMinutes)],
  );
  const row = (await d.query<{ locked_at: Date; expires_at: Date }>(`select locked_at, expires_at from checkout_sessions where id = $1`, [id])).rows[0];
  return { id, currency, rate, lockedAt: row.locked_at, expiresAt: row.expires_at };
}
