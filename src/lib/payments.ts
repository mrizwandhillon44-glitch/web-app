/**
 * Payment gateway - SANDBOX ONLY (A9).
 * A card form posts the card to /api/payments/tokenise, which validates it, returns a short-lived signed
 * token + last four digits + brand, and immediately discards the number and CVC. Only the token and last
 * four digits are ever stored or logged.
 *
 * Test cards:  4242 4242 4242 4242 (approved)   4000 0000 0000 0002 (declined)   4000 0000 0000 9995 (insufficient funds)
 *
 * For production, replace this module with a real gateway (e.g. Stripe Elements + PaymentIntents) so card data
 * never reaches this server at all.
 */
import { SignJWT, jwtVerify } from 'jose';
import { HttpError } from './errors';

const key = () => new TextEncoder().encode(process.env.SESSION_SECRET || 'dev-only-secret-maison-sole-please-change-0123456789');

export function luhn(num: string): boolean {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return num.length >= 13 && sum % 10 === 0;
}
export function cardBrand(n: string): string {
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'Amex';
  return 'Card';
}

export async function tokeniseCard(c: { number: string; expMonth: number; expYear: number; cvc: string; name: string }) {
  const num = c.number.replace(/\s|-/g, '');
  const fields: Record<string, string> = {};
  if (!/^\d{13,19}$/.test(num) || !luhn(num)) fields.number = 'Enter a valid card number';
  const now = new Date();
  const y = c.expYear < 100 ? 2000 + c.expYear : c.expYear;
  if (!(c.expMonth >= 1 && c.expMonth <= 12)) fields.expiry = 'Enter a valid expiry month';
  else if (y < now.getFullYear() || (y === now.getFullYear() && c.expMonth < now.getMonth() + 1)) fields.expiry = 'This card has expired';
  if (!/^\d{3,4}$/.test(c.cvc)) fields.cvc = 'Enter the 3 or 4 digit security code';
  if (!c.name || c.name.trim().length < 2) fields.name = 'Enter the name on the card';
  if (Object.keys(fields).length) throw new HttpError(422, 'Please check your card details', fields);

  const outcome = num === '4000000000000002' ? 'declined' : num === '4000000000009995' ? 'insufficient' : 'approved';
  const last4 = num.slice(-4);
  const brand = cardBrand(num);
  const token = await new SignJWT({ last4, brand, outcome })
    .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setJti(crypto.randomUUID()).setExpirationTime('20m').sign(key());
  return { token: 'tok_test_' + token, last4, brand };
}

export async function chargeToken(token: string, _amount: number, _currency: string): Promise<{ last4: string; brand: string; reference: string }> {
  try {
    const { payload } = await jwtVerify(token.replace(/^tok_test_/, ''), key());
    if (payload.outcome === 'declined') throw new HttpError(402, 'Your card was declined. Please use a different card.', undefined, 'CARD_DECLINED');
    if (payload.outcome === 'insufficient') throw new HttpError(402, 'Your card has insufficient funds. Please use a different card.', undefined, 'CARD_DECLINED');
    return { last4: String(payload.last4), brand: String(payload.brand), reference: 'ch_test_' + String(payload.jti).slice(0, 12) };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(402, 'Your card details have expired. Please enter them again.', undefined, 'CARD_TOKEN');
  }
}
