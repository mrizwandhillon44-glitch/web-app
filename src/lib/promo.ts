/** Promo code validation (A6): unknown, expired, used up and per-customer limits give specific messages. */
import { db } from './db';
import type { PromoDef } from './pricing';
import { fmtDate } from './util';

export async function validatePromo(codeRaw: string, userId: number | null): Promise<{ def: PromoDef } | { error: string }> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { error: 'Enter a promo code.' };
  const d = await db();
  const p = (await d.query(`select * from promo_codes where upper(code) = $1`, [code])).rows[0];
  if (!p || !p.is_active) return { error: 'That code is not recognised.' };
  const now = Date.now();
  if (new Date(p.starts_at).getTime() > now) return { error: `This code is not active yet. It starts on ${fmtDate(p.starts_at, false)}.` };
  if (new Date(p.ends_at).getTime() < now) return { error: `This code expired on ${fmtDate(p.ends_at, false)}.` };
  if (p.usage_limit != null) {
    const used = (await d.query(`select count(*)::int n from promo_redemptions where promo_id = $1`, [p.id])).rows[0].n;
    if (used >= p.usage_limit) return { error: 'This code has been fully redeemed.' };
  }
  if (userId && p.per_customer_limit != null) {
    const mine = (await d.query(`select count(*)::int n from promo_redemptions where promo_id = $1 and user_id = $2`, [p.id, userId])).rows[0].n;
    if (mine >= p.per_customer_limit) return { error: 'You have already used this code the maximum number of times.' };
  }
  return { def: { code: p.code, kind: p.kind, value: Number(p.value), minSpendPkr: Number(p.min_spend_pkr) } };
}
