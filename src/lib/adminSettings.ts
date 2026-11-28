/** Admin-editable settings (promo codes, rules, staff users). */
import { z } from 'zod';
import { db } from './db';
import { DEFAULT_RULES, getRules, saveRules, type Rules } from './rules';
import { HttpError } from './errors';
import { hashPassword, type SessionUser } from './auth';
import { normaliseMobile, passwordSchema, validMobile, mobileMessage } from './validation';
import { getRate, storeRate } from './fx';

const num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const bandSchema = z.array(z.object({ below: num(0.01, 1e7), fee: num(0, 1e5) })).min(1).max(6);
export const rulesSchema = z.object({
  fxMarginMultiplier: num(1, 1.5),
  tax: z.object({ PK: num(0, 50), UK: num(0, 50) }),
  loyalty: z.array(z.object({ tier: z.string().trim().min(1).max(20), minSpendPkr: num(0, 1e8), pct: num(0, 30) })).min(1).max(6),
  bundlePct: num(0, 50), discountCapPct: num(0, 90),
  limits: z.object({ PK: z.object({ min: num(0, 1e7), max: num(1, 1e8) }), UK: z.object({ min: num(0, 1e5), max: num(1, 1e6) }), maxQtyPerVariant: num(1, 50) }),
  delivery: z.object({ PK: bandSchema, UK: bandSchema }),
  cod: z.object({ fee: num(0, 10000), maxOrderPkr: num(0, 1e7) }),
  confirmHours: num(1, 168), bankTransferHours: num(1, 168), maxContactAttempts: num(1, 10), extraDeliveryAttempts: num(0, 5),
  returnDays: num(1, 90), lowStockThreshold: num(0, 100), lockout: z.object({ maxAttempts: num(1, 20), minutes: num(1, 1440) }),
  resetLinkMinutes: num(5, 1440), cartDays: num(1, 365), rateLockMinutes: num(5, 240), fxRefreshHours: num(1, 168), fxMaxAgeHours: num(1, 720), maxAddresses: num(1, 20),
}).superRefine((v, ctx) => {
  if (v.limits.PK.min >= v.limits.PK.max) ctx.addIssue({ code: 'custom', path: ['limits', 'PK', 'max'], message: 'Maximum must be above the minimum' });
  if (v.limits.UK.min >= v.limits.UK.max) ctx.addIssue({ code: 'custom', path: ['limits', 'UK', 'max'], message: 'Maximum must be above the minimum' });
  const sorted = [...v.loyalty].sort((a, b) => a.minSpendPkr - b.minSpendPkr);
  if (sorted[0].minSpendPkr !== 0) ctx.addIssue({ code: 'custom', path: ['loyalty'], message: 'The lowest loyalty tier must start at 0' });
  for (const c of ['PK', 'UK'] as const) {
    const b = v.delivery[c];
    for (let i = 1; i < b.length; i++) if (b[i].below <= b[i - 1].below) ctx.addIssue({ code: 'custom', path: ['delivery', c], message: 'Delivery bands must be in ascending order' });
  }
});

export async function updateRules(staff: SessionUser, input: unknown): Promise<Rules> {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can change business rules.');
  const parsed = rulesSchema.parse(input) as Rules;
  const merged = { ...DEFAULT_RULES, ...parsed };
  await saveRules(merged, staff.id);
  return merged;
}

export async function setManualRate(staff: SessionUser, rate: number) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can change exchange-rate settings.');
  if (!Number.isFinite(rate) || rate < 50 || rate > 5000) throw new HttpError(422, 'Enter a rate between 50 and 5000 PKR per £1', { rate: 'Out of range' });
  await storeRate(rate, `manual (${staff.fullName})`);
}
export async function refreshRate(staff: SessionUser) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can change exchange-rate settings.');
  return getRate(true);
}
export async function rateHistory() {
  const d = await db();
  return (await d.query<any>(`select * from exchange_rates order by fetched_at desc, id desc limit 10`)).rows;
}

/* ---- promo codes ---- */
export const promoSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3-20 letters or numbers'),
  kind: z.enum(['percentage', 'fixed']),
  value: z.coerce.number().positive('Enter a value above 0'),
  startsAt: z.string().min(1, 'Choose a start date'), endsAt: z.string().min(1, 'Choose an end date'),
  minSpendPkr: z.coerce.number().min(0).default(0),
  usageLimit: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  perCustomerLimit: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  isActive: z.boolean().optional().default(true),
}).superRefine((v, ctx) => {
  if (v.kind === 'percentage' && v.value > 90) ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percentage cannot exceed 90' });
  if (new Date(v.endsAt) <= new Date(v.startsAt)) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end date must be after the start date' });
});
export async function listPromos() {
  const d = await db();
  return (await d.query<any>(`select p.*, (select count(*)::int from promo_redemptions r where r.promo_id = p.id) used from promo_codes p order by p.ends_at desc`)).rows;
}
export async function savePromo(staff: SessionUser, id: number | null, input: unknown) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage promo codes.');
  const v = promoSchema.parse(input); const d = await db();
  const dup = (await d.query(`select 1 from promo_codes where upper(code) = $1 and id <> $2`, [v.code, id ?? 0])).rowCount;
  if (dup) throw new HttpError(422, 'That code already exists', { code: 'Already exists' });
  const args = [v.code, v.kind, v.value, new Date(v.startsAt).toISOString(), new Date(v.endsAt).toISOString(), v.minSpendPkr, v.usageLimit, v.perCustomerLimit, v.isActive];
  if (id) await d.query(`update promo_codes set code=$2, kind=$3, value=$4, starts_at=$5, ends_at=$6, min_spend_pkr=$7, usage_limit=$8, per_customer_limit=$9, is_active=$10 where id=$1`, [id, ...args]);
  else await d.query(`insert into promo_codes(code,kind,value,starts_at,ends_at,min_spend_pkr,usage_limit,per_customer_limit,is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, args);
}
export async function deletePromo(staff: SessionUser, id: number) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage promo codes.');
  const d = await db();
  const used = (await d.query<any>(`select count(*)::int n from promo_redemptions where promo_id = $1`, [id])).rows[0].n;
  if (used) { await d.query(`update promo_codes set is_active = false where id = $1`, [id]); return { deactivated: true }; }
  await d.query(`delete from promo_codes where id = $1`, [id]);
  return { deactivated: false };
}

/* ---- users ---- */
export async function listUsers() {
  const d = await db();
  return (await d.query<any>(`select id, email, full_name, mobile, region, role, email_verified, is_active, locked_until, created_at from users order by role = 'customer', role, created_at desc limit 300`)).rows;
}
const staffSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter a name'), email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
  mobile: z.string().trim().min(1, 'Enter a mobile number'), password: passwordSchema, role: z.enum(['order_handler', 'warehouse', 'admin']),
});
export async function createStaff(staff: SessionUser, input: unknown) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage users.');
  const v = staffSchema.parse(input); const d = await db();
  const mobile = normaliseMobile(v.mobile, 'PK');
  if (!validMobile(mobile, 'PK')) throw new HttpError(422, mobileMessage('PK'), { mobile: mobileMessage('PK') });
  if ((await d.query(`select 1 from users where lower(email) = lower($1)`, [v.email])).rowCount) throw new HttpError(422, 'That email is already registered', { email: 'Already registered' });
  await d.query(`insert into users(email,full_name,mobile,password_hash,region,role,email_verified) values ($1,$2,$3,$4,'PK',$5,true)`, [v.email, v.fullName, mobile, await hashPassword(v.password), v.role]);
}
export async function updateUser(staff: SessionUser, id: number, input: { role?: string; isActive?: boolean; unlock?: boolean }) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage users.');
  const d = await db();
  if (id === staff.id && (input.isActive === false || (input.role && input.role !== 'admin'))) throw new HttpError(409, 'You cannot deactivate or demote your own account.');
  if (input.role && !['customer', 'order_handler', 'warehouse', 'admin'].includes(input.role)) throw new HttpError(422, 'Invalid role');
  if (input.role) await d.query(`update users set role = $2 where id = $1`, [id, input.role]);
  if (typeof input.isActive === 'boolean') await d.query(`update users set is_active = $2 where id = $1`, [id, input.isActive]);
  if (input.unlock) await d.query(`update users set locked_until = null, failed_attempts = 0 where id = $1`, [id]);
}
export { getRules };
