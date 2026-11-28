/**
 * Business rules from Annexe A. Everything an administrator may change lives in the
 * `settings` table (key = "rules") and is merged over these defaults.
 */
import { db } from './db';

export interface DeliveryBand { below: number; fee: number }
export interface Rules {
  fxMarginMultiplier: number;                 // A4: 1.02 = 2% conversion margin
  tax: { PK: number; UK: number };            // A8: percent
  loyalty: { tier: string; minSpendPkr: number; pct: number }[]; // A6
  bundlePct: number;                          // A6 step 2
  discountCapPct: number;                     // A6 cap on steps 2-4
  limits: {                                   // A5
    PK: { min: number; max: number };
    UK: { min: number; max: number };
    maxQtyPerVariant: number;
  };
  delivery: { PK: DeliveryBand[]; UK: DeliveryBand[] }; // A7: at/above the last band = free
  cod: { fee: number; maxOrderPkr: number };  // A9
  confirmHours: number;                       // A10
  bankTransferHours: number;
  maxContactAttempts: number;
  extraDeliveryAttempts: number;              // A11: up to 2 further attempts
  returnDays: number;                         // A13
  lowStockThreshold: number;                  // A12
  lockout: { maxAttempts: number; minutes: number }; // A2
  resetLinkMinutes: number;
  cartDays: number;                           // A3
  rateLockMinutes: number;                    // A4
  fxRefreshHours: number;
  fxMaxAgeHours: number;
  maxAddresses: number;
}

export const DEFAULT_RULES: Rules = {
  fxMarginMultiplier: 1.02,
  tax: { PK: 18, UK: 20 },
  loyalty: [
    { tier: 'Bronze', minSpendPkr: 0, pct: 0 },
    { tier: 'Silver', minSpendPkr: 50000, pct: 5 },
    { tier: 'Gold', minSpendPkr: 150000, pct: 10 },
  ],
  bundlePct: 10,
  discountCapPct: 30,
  limits: { PK: { min: 1500, max: 500000 }, UK: { min: 10, max: 2000 }, maxQtyPerVariant: 5 },
  delivery: {
    PK: [{ below: 5000, fee: 250 }, { below: 10000, fee: 150 }],
    UK: [{ below: 50, fee: 4.99 }, { below: 100, fee: 2.99 }],
  },
  cod: { fee: 100, maxOrderPkr: 50000 },
  confirmHours: 24,
  bankTransferHours: 48,
  maxContactAttempts: 3,
  extraDeliveryAttempts: 2,
  returnDays: 14,
  lowStockThreshold: 5,
  lockout: { maxAttempts: 5, minutes: 15 },
  resetLinkMinutes: 30,
  cartDays: 30,
  rateLockMinutes: 30,
  fxRefreshHours: 24,
  fxMaxAgeHours: 72,
  maxAddresses: 5,
};

function merge<T>(base: T, patch: any): T {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return (patch ?? base) as T;
  const out: any = { ...base };
  for (const k of Object.keys(base as object)) {
    if (patch && patch[k] !== undefined) out[k] = merge((base as any)[k], patch[k]);
  }
  return out;
}

/**
 * Rules change rarely but are read on every page, so they are cached:
 * in production, for a few seconds per server instance (RULES_CACHE_MS, default 15000; 0 = off). Saving rules clears the cache.
 */
const RULES_TTL = Number(process.env.RULES_CACHE_MS ?? (process.env.NODE_ENV === 'production' ? 15000 : 0));
let rulesMemo: { at: number; v: Rules } | null = null;
export async function getRules(): Promise<Rules> {
  if (RULES_TTL && rulesMemo && Date.now() - rulesMemo.at < RULES_TTL) return rulesMemo.v;
  const d = await db();
  const r = await d.query<{ value: unknown }>(`select value from settings where key = 'rules'`);
  const v = r.rows[0] ? merge(DEFAULT_RULES, r.rows[0].value) : DEFAULT_RULES;
  if (RULES_TTL) rulesMemo = { at: Date.now(), v };
  return v;
}

export async function saveRules(rules: Rules, userId: number | null) {
  const d = await db();
  rulesMemo = null;
  await d.query(
    `insert into settings(key, value, updated_at, updated_by) values ('rules', $1::jsonb, now(), $2)
     on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [JSON.stringify(rules), userId],
  );
  rulesMemo = null;
}

/** Loyalty tier for a 12-month spend (PKR) - A6 */
export function loyaltyFor(rules: Rules, spendPkr: number) {
  const tiers = [...rules.loyalty].sort((a, b) => a.minSpendPkr - b.minSpendPkr);
  let current = tiers[0];
  for (const t of tiers) if (spendPkr >= t.minSpendPkr) current = t;
  return current;
}
