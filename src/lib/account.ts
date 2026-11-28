/** Accounts (A2): registration, email verification, password reset, profile, addresses, wishlist. */
import { db } from './db';
import { getRules } from './rules';
import { HttpError } from './errors';
import { hashPassword, newToken, sha256, type SessionUser } from './auth';
import { addressSchema, normaliseMobile, passwordSchema, registerSchema, validMobile, mobileMessage } from './validation';
import { z } from 'zod';

const appUrl = () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const showLinks = () => process.env.DEV_SHOW_LINKS !== 'false';

async function issueToken(userId: number, purpose: 'verify_email' | 'reset_password', minutes: number) {
  const d = await db();
  const raw = newToken();
  await d.query(`update auth_tokens set used_at = now() where user_id = $1 and purpose = $2 and used_at is null`, [userId, purpose]);
  await d.query(`insert into auth_tokens(token, user_id, purpose, expires_at) values ($1,$2,$3, now() + ($4 || ' minutes')::interval)`, [sha256(raw), userId, purpose, String(minutes)]);
  return raw;
}

export async function registerUser(input: unknown) {
  const v = registerSchema.parse(input);
  const d = await db();
  const exists = (await d.query(`select 1 from users where lower(email) = lower($1)`, [v.email])).rowCount;
  if (exists) throw new HttpError(422, 'An account with this email already exists. Try signing in.', { email: 'This email is already registered' });
  const mobile = normaliseMobile(v.mobile, v.region);
  const id = (await d.query<any>(
    `insert into users(email, full_name, mobile, password_hash, region) values ($1,$2,$3,$4,$5) returning id`,
    [v.email, v.fullName, mobile, await hashPassword(v.password), v.region])).rows[0].id as number;
  const link = await sendVerification(id, v.email, v.fullName);
  return { id, devLink: showLinks() ? link : undefined };
}

export async function sendVerification(userId: number, email: string, name: string) {
  const d = await db();
  const raw = await issueToken(userId, 'verify_email', 60 * 24);
  const link = `${appUrl()}/verify-email?token=${raw}`;
  await d.query(`insert into notifications(audience,user_id,channel,recipient,subject,body) values ('customer',$1,'email',$2,'Verify your Maison Sole email address',$3)`,
    [userId, email, `Hi ${name}, please verify your email address to place your first order: ${link} (valid for 24 hours).`]);
  return link;
}

export async function verifyEmail(token: string) {
  const d = await db();
  const r = (await d.query<any>(`select * from auth_tokens where token = $1 and purpose = 'verify_email'`, [sha256(token)])).rows[0];
  if (!r || r.used_at || new Date(r.expires_at) < new Date()) throw new HttpError(400, 'This verification link is invalid or has expired. Request a new one from your account page.');
  await d.query(`update users set email_verified = true where id = $1`, [r.user_id]);
  await d.query(`update auth_tokens set used_at = now() where token = $1`, [r.token]);
}

export async function requestPasswordReset(emailRaw: string) {
  const email = z.string().trim().pipe(z.email('Enter a valid email address')).parse(emailRaw);
  const d = await db(); const rules = await getRules();
  const u = (await d.query<any>(`select id, full_name from users where lower(email) = lower($1) and is_active`, [email])).rows[0];
  if (!u) return { devLink: undefined }; // do not reveal whether the email exists
  const raw = await issueToken(u.id, 'reset_password', rules.resetLinkMinutes);
  const link = `${appUrl()}/reset-password?token=${raw}`;
  await d.query(`insert into notifications(audience,user_id,channel,recipient,subject,body) values ('customer',$1,'email',$2,'Reset your Maison Sole password',$3)`,
    [u.id, email, `Hi ${u.full_name}, use this link to choose a new password: ${link} (expires in ${rules.resetLinkMinutes} minutes). If you did not ask for this, ignore this email.`]);
  return { devLink: showLinks() ? link : undefined };
}

export async function resetPassword(token: string, password: string) {
  const pw = passwordSchema.safeParse(password);
  if (!pw.success) throw new HttpError(422, pw.error.issues[0].message, { password: pw.error.issues[0].message });
  const d = await db();
  const r = (await d.query<any>(`select * from auth_tokens where token = $1 and purpose = 'reset_password'`, [sha256(token)])).rows[0];
  if (!r || r.used_at || new Date(r.expires_at) < new Date()) throw new HttpError(400, 'This password-reset link has expired or was already used. Please request a new one.');
  await d.query(`update users set password_hash = $2, failed_attempts = 0, locked_until = null where id = $1`, [r.user_id, await hashPassword(password)]);
  await d.query(`update auth_tokens set used_at = now() where token = $1`, [r.token]);
}

export async function updateProfile(user: SessionUser, input: { fullName?: string; mobile?: string }) {
  const d = await db();
  const name = (input.fullName ?? user.fullName).trim();
  if (name.length < 2) throw new HttpError(422, 'Enter your full name', { fullName: 'Enter your full name' });
  const mobile = normaliseMobile(input.mobile ?? user.mobile, user.region);
  if (!validMobile(mobile, user.region)) throw new HttpError(422, mobileMessage(user.region), { mobile: mobileMessage(user.region) });
  await d.query(`update users set full_name = $2, mobile = $3 where id = $1`, [user.id, name, mobile]);
}

export async function listAddresses(userId: number) {
  const d = await db();
  return (await d.query<any>(`select * from addresses where user_id = $1 order by is_default desc, id`, [userId])).rows;
}
export async function saveAddress(userId: number, id: number | null, input: unknown) {
  const v = addressSchema.parse(input);
  const d = await db(); const rules = await getRules();
  const phone = normaliseMobile(v.phone, v.country);
  const count = (await d.query<any>(`select count(*)::int n from addresses where user_id = $1`, [userId])).rows[0].n;
  if (!id && count >= rules.maxAddresses) throw new HttpError(409, `You can save up to ${rules.maxAddresses} delivery addresses. Delete one to add another.`);
  return d.tx(async (q) => {
    const makeDefault = v.isDefault || count === 0;
    if (makeDefault) await q.query(`update addresses set is_default = false where user_id = $1`, [userId]);
    if (id) {
      const r = await q.query(`update addresses set label=$3, recipient_name=$4, phone=$5, line1=$6, line2=$7, city=$8, province=$9, postcode=$10, country=$11, is_default = case when $12 then true else is_default end
                               where id = $1 and user_id = $2`,
        [id, userId, v.label, v.recipientName, phone, v.line1, v.line2 || null, v.city, v.province || null, v.country === 'UK' ? v.postcode.toUpperCase() : null, v.country, makeDefault]);
      if (!r.rowCount) throw new HttpError(404, 'Address not found');
      return { id };
    }
    const r = await q.query<any>(`insert into addresses(user_id,label,recipient_name,phone,line1,line2,city,province,postcode,country,is_default) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [userId, v.label, v.recipientName, phone, v.line1, v.line2 || null, v.city, v.province || null, v.country === 'UK' ? v.postcode.toUpperCase() : null, v.country, makeDefault]);
    return { id: r.rows[0].id as number };
  });
}
export async function deleteAddress(userId: number, id: number) {
  const d = await db();
  await d.query(`delete from addresses where id = $1 and user_id = $2`, [id, userId]);
  const left = (await d.query<any>(`select id from addresses where user_id = $1 order by id limit 1`, [userId])).rows[0];
  const hasDefault = (await d.query(`select 1 from addresses where user_id = $1 and is_default`, [userId])).rowCount;
  if (left && !hasDefault) await d.query(`update addresses set is_default = true where id = $1`, [left.id]);
}

export async function wishlistIds(userId: number): Promise<number[]> {
  const d = await db();
  return (await d.query<any>(`select product_id from wishlist where user_id = $1`, [userId])).rows.map((r) => r.product_id);
}
export async function toggleWishlist(userId: number, productId: number, on: boolean) {
  const d = await db();
  if (on) await d.query(`insert into wishlist(user_id, product_id) values ($1,$2) on conflict do nothing`, [userId, productId]);
  else await d.query(`delete from wishlist where user_id = $1 and product_id = $2`, [userId, productId]);
}
