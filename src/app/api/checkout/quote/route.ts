import { route, json, bad } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRules } from "@/lib/rules";
import { buildCart, getServerCart, syncServerCart } from "@/lib/cart";
import { lockRate } from "@/lib/fx";
import { currencyForCountry, r2 } from "@/lib/money";
import { HttpError } from "@/lib/errors";

/** Prices the checkout for the chosen delivery address + payment method and (re)locks the exchange rate for 30 minutes (A4). */
export const POST = route(async (req) => {
  const u = await requireUser();
  const b = await json(req);
  const d = await db(); const rules = await getRules();
  const addr = (await d.query<any>(`select * from addresses where id = $1 and user_id = $2`, [Number(b.addressId), u.id])).rows[0];
  if (!addr) throw bad("Choose a delivery address");
  const currency = currencyForCountry(addr.country);
  let sess = b.sessionId ? (await d.query<any>(`select * from checkout_sessions where id = $1 and user_id = $2`, [String(b.sessionId), u.id])).rows[0] : null;
  let relocked = false;
  if (!sess || sess.currency !== currency || new Date(sess.expires_at).getTime() < Date.now()) {
    try { sess = await lockRate(u.id, currency); }
    catch (e: any) { if (e?.fxUnavailable) throw new HttpError(503, e.message, undefined, "FX_UNAVAILABLE"); throw e; }
    sess = { id: sess.id, currency, pkr_per_gbp: sess.rate, locked_at: sess.lockedAt, expires_at: sess.expiresAt };
    relocked = !!b.sessionId;
  }
  const method = ["card", "cod", "bank_transfer"].includes(b.paymentMethod) ? b.paymentMethod : "card";
  const items = await getServerCart(u.id);
  const view = await buildCart(items, { country: addr.country, userId: u.id, promoCode: b.promo || null, cod: method === "cod", rate: sess.pkr_per_gbp, rules });
  await syncServerCart(u.id, view, items.map((i) => i.variantId));
  const base = r2(view.pricing.total - view.pricing.codFee);
  return {
    view,
    session: { id: sess.id, currency, rate: sess.pkr_per_gbp, expiresAt: new Date(sess.expires_at).toISOString(), lockedAt: new Date(sess.locked_at).toISOString(), relocked },
    payment: { card: true, cod: addr.country === "PK" && base <= rules.cod.maxOrderPkr, codMax: rules.cod.maxOrderPkr, codFee: rules.cod.fee, bank: addr.country === "PK", bankHours: rules.bankTransferHours },
    country: addr.country, emailVerified: u.emailVerified,
  };
});
