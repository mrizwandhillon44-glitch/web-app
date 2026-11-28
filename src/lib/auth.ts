/** Authentication: bcrypt-hashed passwords, signed httpOnly session cookie, role checks, lockout (A2, A14). */
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';
import { HttpError } from './errors';
import { getRules } from './rules';

export type Role = 'customer' | 'order_handler' | 'warehouse' | 'admin';
export interface SessionUser {
  id: number; email: string; fullName: string; mobile: string; region: 'PK' | 'UK';
  role: Role; emailVerified: boolean; storeCreditPkr: number;
}

const COOKIE = 'ms_session';
const SEVEN_DAYS = 60 * 60 * 24 * 7;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production' && (!s || s.length < 32 || s.startsWith('change-me'))) {
    throw new Error('SESSION_SECRET must be set to a long random value in production');
  }
  return new TextEncoder().encode(s || 'dev-only-secret-maison-sole-please-change-0123456789');
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
export const newToken = () => randomBytes(32).toString('hex');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function startSession(userId: number) {
  const jwt = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SEVEN_DAYS}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SEVEN_DAYS,
  });
}
export async function endSession() { (await cookies()).delete(COOKIE); }

const rowToUser = (r: any): SessionUser => ({
  id: r.id, email: r.email, fullName: r.full_name, mobile: r.mobile, region: r.region,
  role: r.role, emailVerified: r.email_verified, storeCreditPkr: r.store_credit_pkr,
});

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const d = await db();
    const r = await d.query(`select * from users where id = $1 and is_active`, [payload.uid]);
    return r.rows[0] ? rowToUser(r.rows[0]) : null;
  } catch { return null; }
}

/** Same as getSession, but looked up once per page render (layout, page and price context share it). Use in Server Components only. */
export const getSessionOnce = cache(getSession);

export async function requireUser(): Promise<SessionUser> {
  const u = await getSession();
  if (!u) throw new HttpError(401, 'Please sign in to continue');
  return u;
}
export const isStaff = (r: Role) => r !== 'customer';

/** API guard: staff roles only (admin is always allowed). */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== 'admin' && !roles.includes(u.role)) throw new HttpError(403, 'Your role does not allow this action');
  return u;
}

/** Page guards (redirect instead of throwing). */
export async function pageUser(next = '/account'): Promise<SessionUser> {
  const u = await getSessionOnce();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}
export async function pageStaff(next = '/admin', ...roles: Role[]): Promise<SessionUser> {
  const u = await pageUser(next);
  if (u.role === 'customer') redirect('/account');
  if (roles.length && u.role !== 'admin' && !roles.includes(u.role)) redirect('/admin');
  return u;
}

/** Login with lockout: 5 failed attempts lock the account for 15 minutes (A2; same rule for staff, A14). */
export async function authenticate(email: string, password: string): Promise<SessionUser> {
  const d = await db();
  const rules = await getRules();
  const r = await d.query(`select * from users where lower(email) = lower($1)`, [email.trim()]);
  const u = r.rows[0];
  const generic = new HttpError(401, 'Incorrect email or password');
  if (!u || !u.is_active) { await bcrypt.compare(password, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali'); throw generic; }
  if (u.locked_until && new Date(u.locked_until) > new Date()) {
    const mins = Math.ceil((new Date(u.locked_until).getTime() - Date.now()) / 60000);
    throw new HttpError(423, `This account is locked after too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, undefined, 'LOCKED');
  }
  const ok = await verifyPassword(password, u.password_hash);
  if (!ok) {
    const attempts = u.failed_attempts + 1;
    if (attempts >= rules.lockout.maxAttempts) {
      await d.query(`update users set failed_attempts = 0, locked_until = now() + ($2 || ' minutes')::interval where id = $1`, [u.id, String(rules.lockout.minutes)]);
      throw new HttpError(423, `Too many failed attempts. This account is locked for ${rules.lockout.minutes} minutes.`, undefined, 'LOCKED');
    }
    await d.query(`update users set failed_attempts = $2 where id = $1`, [u.id, attempts]);
    const left = rules.lockout.maxAttempts - attempts;
    throw new HttpError(401, `Incorrect email or password. ${left} attempt${left === 1 ? '' : 's'} left before the account is locked.`);
  }
  await d.query(`update users set failed_attempts = 0, locked_until = null where id = $1`, [u.id]);
  return rowToUser(u);
}
