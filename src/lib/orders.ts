/**
 * Order lifecycle (A10, A11, A12, A13).
 *
 * NOTE on transactions: inside `d.tx(...)` only the transaction handle `q` may be used. Everything that needs
 * another connection (rules, FX, promo checks) is loaded BEFORE the transaction starts.
 */
import { db, type Queryable } from './db';
import { getRules, type Rules } from './rules';
import { buildCart, getServerCart, syncServerCart } from './cart';
import { priceCart, type PricedCart, type PromoDef } from './pricing';
import { currencyForCountry, fmt, r2, type Currency } from './money';
import { chargeToken } from './payments';
import { notifyCustomer, notifyStaff } from './notify';
import { moveStock, SYSTEM, type Actor } from './stock';
import { CUSTOMER_CANCELLABLE, CUSTOMER_TEXT, STATUS_LABEL, TRANSITIONS, canMove, type OrderStatus } from './orderFlow';
import { HttpError } from './errors';
import type { SessionUser } from './auth';
import { addressSchema, normaliseMobile } from './validation';
import { fmtDate } from './util';

export type OrderRow = Record<string, any>;
const staffActor = (u: { id: number; fullName: string; role: string }): Actor => ({ id: u.id, label: `${u.fullName} (${u.role.replace('_', ' ')})` });
export { staffActor };

/* ----------------------------------------------------------------------------------------------- helpers */
async function nextOrderNo(q: Queryable, day?: string): Promise<string> {
  const r = await q.query<{ n: number; d: string }>(
    `insert into order_counters(day, n) values (coalesce($1::date, (now() at time zone 'Asia/Karachi')::date), 1)
     on conflict (day) do update set n = order_counters.n + 1 returning n, to_char(day, 'YYYYMMDD') as d`, [day ?? null]);
  return `MS-${r.rows[0].d}-${String(r.rows[0].n).padStart(4, '0')}`;
}

export interface OrderLineInsert {
  variantId: number; productId: number; sku: string; name: string; category: string; sub: string; colour: string; size: string | null;
  qty: number; pricePkr: number; salePkr: number | null; returnable: boolean; picked?: boolean;
}
export interface OrderInsert {
  orderNo: string; userId: number; status: OrderStatus; pricing: PricedCart; lines: OrderLineInsert[]; rate: number | null;
  payment: { method: 'card' | 'cod' | 'bank_transfer'; status: string; token?: string | null; last4?: string | null; brand?: string | null };
  contact: { name: string; email: string; phone: string }; address: Record<string, unknown>;
  placedAt?: Date; confirmDeadline: Date; paymentDueAt?: Date | null; promoCode?: string | null;
  extra?: Record<string, unknown>;
}

export async function insertOrderRows(q: Queryable, o: OrderInsert): Promise<number> {
  const p = o.pricing;
  const placedAt = o.placedAt ?? new Date();
  const r = await q.query<{ id: number }>(
    `insert into orders(order_no,user_id,status,currency,country,pkr_per_gbp,loyalty_tier,loyalty_pct,full_price_goods,sale_savings,bundle_discount,
       loyalty_discount,promo_code,promo_discount,goods_total,delivery_fee,cod_fee,total,tax_rate,tax_amount,payment_method,payment_status,card_token,
       card_last4,card_brand,contact_name,contact_email,contact_phone,address,placed_at,confirm_deadline,payment_due_at,updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29::jsonb,$30,$31,$32,$30)
     returning id`,
    [o.orderNo, o.userId, o.status, p.currency, p.country, o.rate, p.loyaltyTier, p.loyaltyPct, p.fullPriceGoods, p.saleSavings, p.bundle,
     p.loyalty, o.promoCode ?? p.promoCode, p.promo, p.goodsTotal, p.delivery, p.codFee, p.total, p.taxRate, p.tax, o.payment.method, o.payment.status,
     o.payment.token ?? null, o.payment.last4 ?? null, o.payment.brand ?? null, o.contact.name, o.contact.email, o.contact.phone,
     JSON.stringify(o.address), placedAt.toISOString(), o.confirmDeadline.toISOString(), o.paymentDueAt ? o.paymentDueAt.toISOString() : null]);
  const id = r.rows[0].id;
  for (let i = 0; i < o.lines.length; i++) {
    const l = o.lines[i]; const pl = p.lines[i];
    await q.query(
      `insert into order_items(order_id,variant_id,product_id,sku,name,category_slug,subcategory_slug,colour,size,qty,price_pkr,sale_pkr,list_unit,unit_price,
         is_sale,line_total,discount_alloc,returnable,picked) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [id, l.variantId, l.productId, l.sku, l.name, l.category, l.sub, l.colour, l.size, l.qty, l.pricePkr, l.salePkr, pl.listUnit, pl.unit, pl.isSale,
       pl.lineTotal, pl.discountAlloc, l.returnable, l.picked ?? false]);
  }
  return id;
}

async function lockOrder(q: Queryable, orderNo: string): Promise<OrderRow> {
  const o = (await q.query<OrderRow>(`select * from orders where order_no = $1 for update`, [orderNo])).rows[0];
  if (!o) throw new HttpError(404, 'Order not found');
  return o;
}
const itemsOf = async (q: Queryable, orderId: number) =>
  (await q.query<OrderRow>(`select * from order_items where order_id = $1 order by id`, [orderId])).rows;

function statusMessage(o: OrderRow, to: OrderStatus, extra?: string) {
  return `Maison Sole order ${o.order_no}: ${CUSTOMER_TEXT[to]}.${extra ? ' ' + extra : ''}`;
}

async function setStatus(q: Queryable, o: OrderRow, to: OrderStatus, actor: Actor, note: string | null, set: Record<string, unknown> = {}, extraMsg?: string) {
  const from = o.status as OrderStatus;
  if (!TRANSITIONS[from]?.includes(to)) {
    throw new HttpError(409, `An order cannot move from "${STATUS_LABEL[from]}" to "${STATUS_LABEL[to]}". Staff can only move an order to the next valid stage.`);
  }
  const cols = Object.keys(set);
  const sets = ['status = $2', 'updated_at = now()', ...cols.map((c, i) => `${c} = $${i + 3}`)];
  await q.query(`update orders set ${sets.join(', ')} where id = $1`, [o.id, to, ...cols.map((c) => set[c])]);
  await q.query(`insert into order_status_history(order_id,from_status,to_status,actor_user_id,actor_label,note) values ($1,$2,$3,$4,$5,$6)`,
    [o.id, from, to, actor.id, actor.label, note]);
  await notifyCustomer(q, { userId: o.user_id, email: o.contact_email, mobile: o.contact_phone, orderNo: o.order_no, subject: `Order ${o.order_no}: ${CUSTOMER_TEXT[to]}`, body: statusMessage(o, to, extraMsg) });
  o.status = to; Object.assign(o, set);
}

async function paymentEvent(q: Queryable, o: OrderRow, kind: string, amount: number, actor: Actor, reference?: string) {
  await q.query(`insert into payment_events(order_id,kind,amount,currency,reference,actor_label) values ($1,$2,$3,$4,$5,$6)`,
    [o.id, kind, amount, o.currency, reference ?? null, actor.label]);
}

/** Refund a prepaid order. Card refunds go back to the original card automatically; other prepaid orders are flagged for a manual refund. */
async function refundPrepaid(q: Queryable, o: OrderRow, amount: number, actor: Actor, reason: string, full: boolean) {
  if (o.payment_status !== 'paid' && o.payment_status !== 'cod_collected') return;
  if (amount <= 0) return;
  if (o.payment_method === 'card') {
    await paymentEvent(q, o, 'refund', amount, actor, 'rf_test_' + Math.random().toString(36).slice(2, 10));
    if (full) { await q.query(`update orders set payment_status = 'refunded' where id = $1`, [o.id]); o.payment_status = 'refunded'; }
  } else {
    await paymentEvent(q, o, 'refund_due', amount, actor, reason);
    if (full) { await q.query(`update orders set payment_status = 'refund_due' where id = $1`, [o.id]); o.payment_status = 'refund_due'; }
  }
}

/** Cancel (A10, A12, A13): before confirmation the reservation is released, afterwards stock is put back on hand. */
async function cancelTx(q: Queryable, o: OrderRow, rules: Rules, actor: Actor, reason: string, by: string) {
  const items = await itemsOf(q, o.id);
  const wasConfirmed = o.status !== 'awaiting_confirmation';
  for (const it of items) {
    await moveStock(q, rules.lowStockThreshold, wasConfirmed
      ? { variantId: it.variant_id, dOnHand: it.qty, dReserved: 0, event: 'cancel_after_confirmation', reason, orderNo: o.order_no, actor }
      : { variantId: it.variant_id, dOnHand: 0, dReserved: -it.qty, event: 'cancel_before_confirmation', reason, orderNo: o.order_no, actor });
  }
  await refundPrepaid(q, o, Number(o.total), actor, `Order cancelled: ${reason}`, true);
  await setStatus(q, o, 'cancelled', actor, reason, { cancel_reason: reason, cancelled_by: by },
    o.payment_method === 'card' && o.payment_status === 'refunded' ? 'Your card payment will be refunded.' : undefined);
}

/* ----------------------------------------------------------------------------------------------- placing an order */
export interface PlaceInput { sessionId: string; addressId: number; paymentMethod: 'card' | 'cod' | 'bank_transfer'; cardToken?: string; promoCode?: string | null }

export async function placeOrder(user: SessionUser, input: PlaceInput): Promise<{ orderNo: string }> {
  const d = await db();
  const rules = await getRules();
  if (!user.emailVerified) throw new HttpError(403, 'Please verify your email address before placing your first order. We emailed you a link when you registered.', undefined, 'EMAIL_UNVERIFIED');

  const sess = (await d.query<any>(`select * from checkout_sessions where id = $1 and user_id = $2`, [input.sessionId, user.id])).rows[0];
  if (!sess) throw new HttpError(409, 'Your checkout session has expired. Please review your order again.', undefined, 'SESSION_EXPIRED');
  if (new Date(sess.expires_at).getTime() < Date.now()) throw new HttpError(409, 'Your price lock has expired. We have refreshed the exchange rate - please review your total and try again.', undefined, 'RATE_EXPIRED');
  const addr = (await d.query<any>(`select * from addresses where id = $1 and user_id = $2`, [input.addressId, user.id])).rows[0];
  if (!addr) throw new HttpError(400, 'Choose a delivery address', { address: 'Choose a delivery address' });
  const currency = currencyForCountry(addr.country);
  if (currency !== sess.currency) throw new HttpError(409, `The checkout currency must match the delivery country. Please review your order in ${currency}.`, undefined, 'CURRENCY_MISMATCH');
  if (input.paymentMethod !== 'card' && addr.country !== 'PK') throw new HttpError(400, 'Cash on delivery and bank transfer are available for Pakistan only.', { payment: 'Choose card payment for UK delivery' });

  const cartItems = await getServerCart(user.id);
  if (!cartItems.length) throw new HttpError(400, 'Your bag is empty');
  const view = await buildCart(cartItems, { country: addr.country, userId: user.id, promoCode: input.promoCode, cod: input.paymentMethod === 'cod', rate: sess.pkr_per_gbp, rules });
  if (view.adjusted) {
    await syncServerCart(user.id, view, cartItems.map((c) => c.variantId));
    throw new HttpError(409, `We updated your bag because stock or prices changed: ${view.notices.join(' ')}`, undefined, 'CART_CHANGED');
  }
  if (view.promo?.error) throw new HttpError(409, `Your promo code could not be applied: ${view.promo.error}`, undefined, 'PROMO_INVALID');
  const pricing = view.pricing;
  if (!pricing.limits.ok) throw new HttpError(400, pricing.limits.message ?? 'Order limits not met');
  if (input.paymentMethod === 'cod' && r2(pricing.total - pricing.codFee) > rules.cod.maxOrderPkr) {
    throw new HttpError(400, `Cash on delivery is available for orders up to ${fmt(rules.cod.maxOrderPkr, 'PKR')}.`, { payment: 'Choose card or bank transfer for larger orders' });
  }

  let card: { last4: string; brand: string; reference: string } | null = null;
  if (input.paymentMethod === 'card') {
    if (!input.cardToken) throw new HttpError(400, 'Enter your card details', { card: 'Enter your card details' });
    card = await chargeToken(input.cardToken, pricing.total, currency); // sandbox authorisation; declined cards stop here, before stock is reserved
  }

  const promo = pricing.promoCode ? (await d.query<any>(`select id, usage_limit from promo_codes where upper(code) = upper($1)`, [pricing.promoCode])).rows[0] : null;
  const confirmHours = input.paymentMethod === 'bank_transfer' ? rules.bankTransferHours : rules.confirmHours;
  const placedAt = new Date();
  const lines: OrderLineInsert[] = view.lines.map((l) => ({
    variantId: l.variantId, productId: l.productId, sku: l.sku, name: l.name, category: l.category, sub: l.subSlug, colour: l.colour, size: l.size,
    qty: l.qty, pricePkr: l.pricePkr, salePkr: l.salePkr, returnable: true,
  }));
  const returnable = (await d.query<any>(`select id, is_returnable from products where id = any($1::int[])`, [lines.map((l) => l.productId)])).rows;
  for (const l of lines) l.returnable = returnable.find((r) => r.id === l.productId)?.is_returnable ?? true;

  const orderNo = await d.tx(async (q) => {
    // Lock the variant rows: the first order placed gets the last unit (A12)
    const locked = (await q.query<any>(
      `select id, stock_on_hand, stock_reserved from variants where id = any($1::int[]) order by id for update`, [lines.map((l) => l.variantId)])).rows;
    for (const l of lines) {
      const v = locked.find((x) => x.id === l.variantId);
      const avail = v ? v.stock_on_hand - v.stock_reserved : 0;
      if (!v || avail < l.qty) {
        throw new HttpError(409, `Sorry - ${l.name}${l.size ? ` (${l.size}, ${l.colour})` : ` (${l.colour})`} is no longer available${avail > 0 ? ` in that quantity (only ${avail} left)` : ''}. Another customer just bought it. Please update your bag.`, undefined, 'OUT_OF_STOCK');
      }
    }
    if (promo?.usage_limit != null) {
      const used = (await q.query<any>(`select count(*)::int n from promo_redemptions where promo_id = $1`, [promo.id])).rows[0].n;
      if (used >= promo.usage_limit) throw new HttpError(409, 'Your promo code has just been fully redeemed.', undefined, 'PROMO_INVALID');
    }
    const no = await nextOrderNo(q);
    const address = { recipientName: addr.recipient_name, phone: addr.phone, line1: addr.line1, line2: addr.line2, city: addr.city, province: addr.province, postcode: addr.postcode, country: addr.country };
    const id = await insertOrderRows(q, {
      orderNo: no, userId: user.id, status: 'awaiting_confirmation', pricing, lines, rate: sess.pkr_per_gbp,
      payment: { method: input.paymentMethod, status: input.paymentMethod === 'card' ? 'paid' : input.paymentMethod === 'cod' ? 'cod_pending' : 'pending',
        token: input.cardToken ?? null, last4: card?.last4 ?? null, brand: card?.brand ?? null },
      contact: { name: user.fullName, email: user.email, phone: user.mobile }, address, placedAt,
      confirmDeadline: new Date(placedAt.getTime() + confirmHours * 3.6e6),
      paymentDueAt: input.paymentMethod === 'bank_transfer' ? new Date(placedAt.getTime() + rules.bankTransferHours * 3.6e6) : null,
    });
    const order = { id, order_no: no, user_id: user.id, status: 'awaiting_confirmation', contact_email: user.email, contact_phone: user.mobile, currency, total: pricing.total };
    await q.query(`insert into order_status_history(order_id,from_status,to_status,actor_label,note) values ($1,null,'awaiting_confirmation',$2,$3)`,
      [id, SYSTEM.label, 'Order placed. Stock reserved.']);
    for (const l of lines) await moveStock(q, rules.lowStockThreshold, { variantId: l.variantId, dOnHand: 0, dReserved: l.qty, event: 'order_placed', reason: 'Order placed', orderNo: no, actor: SYSTEM });
    if (card) await paymentEvent(q, order, 'authorised', pricing.total, SYSTEM, card.reference);
    if (promo) await q.query(`insert into promo_redemptions(promo_id,user_id,order_id) values ($1,$2,$3)`, [promo.id, user.id, id]);
    const bank = input.paymentMethod === 'bank_transfer' ? ` Please transfer ${fmt(pricing.total, currency)} within ${rules.bankTransferHours} hours to Maison Sole (Pvt) Ltd, IBAN PK00 METR 0000 0000 1234 5678 (reference ${no}) or the order is cancelled automatically.` : '';
    await notifyCustomer(q, { userId: user.id, email: user.email, mobile: user.mobile, orderNo: no,
      subject: `We received your order ${no}`,
      body: `Thank you! Order ${no} for ${fmt(pricing.total, currency)} is awaiting confirmation. One of our team will contact you within ${confirmHours} hours to confirm it before we start processing.${bank}` });
    await notifyStaff(q, { subject: `New order ${no}`, body: `${user.fullName} placed ${no} (${fmt(pricing.total, currency)}, ${input.paymentMethod.replace('_', ' ')}). Confirm within ${confirmHours}h.`, orderNo: no });
    await q.query(`delete from cart_items where user_id = $1`, [user.id]);
    await q.query(`delete from checkout_sessions where id = $1`, [input.sessionId]);
    return no;
  });
  return { orderNo };
}

/* ----------------------------------------------------------------------------------------------- reading orders */
export async function getOrderFull(orderNo: string, opts: { userId?: number; staff?: boolean } = {}): Promise<OrderRow | null> {
  const d = await db();
  const o = (await d.query<OrderRow>(`select * from orders where order_no = $1`, [orderNo])).rows[0];
  if (!o) return null;
  if (!opts.staff && o.user_id !== opts.userId) return null;
  const items = await itemsOf(d, o.id);
  const history = (await d.query<OrderRow>(`select * from order_status_history where order_id = $1 order by created_at, id`, [o.id])).rows;
  const returns = (await d.query<OrderRow>(`select * from returns where order_id = $1 order by id`, [o.id])).rows;
  for (const r of returns) r.items = (await d.query<OrderRow>(`select ri.*, oi.name, oi.size, oi.colour, oi.sku, oi.is_sale from return_items ri join order_items oi on oi.id = ri.order_item_id where ri.return_id = $1`, [r.id])).rows;
  const out: OrderRow = { ...o, items, history, returns };
  if (opts.staff) {
    out.contacts = (await d.query<OrderRow>(`select c.*, u.full_name staff_name from contact_attempts c left join users u on u.id = c.staff_user_id where order_id = $1 order by attempted_at, id`, [o.id])).rows;
    out.payments = (await d.query<OrderRow>(`select * from payment_events where order_id = $1 order by created_at, id`, [o.id])).rows;
  }
  return out;
}

export async function listCustomerOrders(userId: number) {
  const d = await db();
  const rows = (await d.query<OrderRow>(`select * from orders where user_id = $1 order by placed_at desc limit 100`, [userId])).rows;
  for (const o of rows) o.items = await itemsOf(d, o.id);
  return rows;
}

export async function listStaffOrders(f: { status?: string; q?: string; limit?: number }) {
  const d = await db();
  const where: string[] = []; const params: unknown[] = [];
  if (f.status && f.status !== 'all') { params.push(f.status); where.push(`o.status = $${params.length}`); }
  if (f.q) { params.push(`%${f.q}%`); where.push(`(o.order_no ilike $${params.length} or o.contact_name ilike $${params.length} or o.contact_email ilike $${params.length})`); }
  const sql = `select o.*, (select coalesce(sum(qty),0)::int from order_items where order_id = o.id) as item_count,
                 (select count(*)::int from contact_attempts where order_id = o.id) as attempts,
                 (select count(*)::int from contact_attempts where order_id = o.id and outcome = 'no_response') as no_responses
               from orders o ${where.length ? 'where ' + where.join(' and ') : ''} order by o.placed_at desc limit ${f.limit ?? 200}`;
  return (await d.query<OrderRow>(sql, params)).rows;
}

/* ----------------------------------------------------------------------------------------------- confirmation (A10) */
export interface ContactInput { method: 'phone' | 'email' | 'sms'; outcome: 'confirmed' | 'amended' | 'cancelled_by_customer' | 'no_response'; notes?: string;
  amend?: { items?: { itemId: number; qty: number }[]; address?: unknown } }

export async function recordContact(staff: SessionUser, orderNo: string, input: ContactInput) {
  const d = await db(); const rules = await getRules(); const actor = staffActor(staff);
  // amendments need a promo definition; load before the transaction
  const pre = (await d.query<OrderRow>(`select promo_code from orders where order_no = $1`, [orderNo])).rows[0];
  if (!pre) throw new HttpError(404, 'Order not found');
  let promoDef: PromoDef | null = null;
  if (pre.promo_code) {
    const p = (await d.query<any>(`select * from promo_codes where upper(code) = upper($1)`, [pre.promo_code])).rows[0];
    if (p) promoDef = { code: p.code, kind: p.kind, value: Number(p.value), minSpendPkr: Number(p.min_spend_pkr) };
  }
  let newAddress: Record<string, unknown> | null = null;
  if (input.outcome === 'amended' && input.amend?.address) {
    const parsed = addressSchema.parse(input.amend.address);
    newAddress = { recipientName: parsed.recipientName, phone: normaliseMobile(parsed.phone, parsed.country), line1: parsed.line1, line2: parsed.line2, city: parsed.city, province: parsed.province, postcode: parsed.postcode, country: parsed.country };
  }

  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (o.status !== 'awaiting_confirmation') throw new HttpError(409, 'Only orders that are awaiting confirmation can be confirmed or amended.');
    const att = (await q.query<any>(`select count(*)::int n, count(*) filter (where outcome = 'no_response')::int nr from contact_attempts where order_id = $1`, [o.id])).rows[0];
    if (input.outcome === 'no_response' && att.nr >= rules.maxContactAttempts) {
      throw new HttpError(409, `The maximum of ${rules.maxContactAttempts} contact attempts has been reached. The order will be cancelled automatically if it is not confirmed in time.`);
    }
    if (input.outcome === 'confirmed' && o.payment_method !== 'card' && input.method !== 'phone') {
      throw new HttpError(422, 'Cash-on-delivery and bank-transfer orders must be confirmed by phone.', { method: 'Use phone for this payment method' });
    }
    await q.query(`insert into contact_attempts(order_id,method,outcome,notes,staff_user_id) values ($1,$2,$3,$4,$5)`,
      [o.id, input.method, input.outcome, input.notes?.trim() || null, staff.id]);

    if (input.outcome === 'confirmed') {
      const items = await itemsOf(q, o.id);
      for (const it of items) await moveStock(q, rules.lowStockThreshold, { variantId: it.variant_id, dOnHand: -it.qty, dReserved: -it.qty, event: 'order_confirmed', reason: 'Order confirmed with customer', orderNo, actor });
      await setStatus(q, o, 'confirmed', actor, `Confirmed by ${input.method}${input.notes ? ': ' + input.notes : ''}`, { confirmed_at: new Date().toISOString() });
    } else if (input.outcome === 'cancelled_by_customer') {
      await cancelTx(q, o, rules, actor, `Cancelled by customer during confirmation${input.notes ? ': ' + input.notes : ''}`, 'customer (via staff)');
    } else if (input.outcome === 'amended') {
      await amendTx(q, o, rules, actor, input.amend?.items ?? [], newAddress, promoDef);
    }
  });
}

/** Reduce quantities, remove items or change the delivery address; discounts, delivery, tax and total are recalculated (A10). */
async function amendTx(q: Queryable, o: OrderRow, rules: Rules, actor: Actor, changes: { itemId: number; qty: number }[], newAddress: Record<string, unknown> | null, promo: PromoDef | null) {
  const items = await itemsOf(q, o.id);
  const next = items.map((it) => {
    const c = changes.find((x) => x.itemId === it.id);
    const qty = c ? Math.max(0, Math.floor(c.qty)) : it.qty;
    if (qty > it.qty) throw new HttpError(422, `During confirmation quantities can only be reduced (${it.name}).`);
    return { it, qty };
  });
  const kept = next.filter((n) => n.qty > 0);
  if (!kept.length) throw new HttpError(422, 'That would remove every item. Record the outcome "Cancelled by customer" instead.');
  if (newAddress && newAddress.country !== o.country) throw new HttpError(422, 'The delivery country cannot change after the order is placed because the currency and tax would change.');

  const pricing = priceCart(kept.map((n) => ({ key: n.it.id, qty: n.qty, pricePkr: n.it.price_pkr, salePkr: n.it.sale_pkr, category: n.it.category_slug })),
    { country: o.country, rate: o.pkr_per_gbp, rules, loyaltyPct: Number(o.loyalty_pct), loyaltyTier: o.loyalty_tier, promo, cod: o.payment_method === 'cod' });
  if (!pricing.limits.ok) throw new HttpError(422, pricing.limits.message ?? 'The amended order is outside the order limits.');

  for (const n of next) {
    const diff = n.it.qty - n.qty;
    if (diff > 0) await moveStock(q, rules.lowStockThreshold, { variantId: n.it.variant_id, dOnHand: 0, dReserved: -diff, event: 'order_amended', reason: 'Order amended during confirmation', orderNo: o.order_no, actor });
    if (n.qty === 0) await q.query(`delete from order_items where id = $1`, [n.it.id]);
  }
  for (let i = 0; i < kept.length; i++) {
    const pl = pricing.lines[i];
    await q.query(`update order_items set qty = $2, line_total = $3, discount_alloc = $4 where id = $1`, [kept[i].it.id, kept[i].qty, pl.lineTotal, pl.discountAlloc]);
  }
  const refundDiff = r2(Number(o.total) - pricing.total);
  await q.query(
    `update orders set full_price_goods=$2, sale_savings=$3, bundle_discount=$4, loyalty_discount=$5, promo_discount=$6, goods_total=$7, delivery_fee=$8,
       cod_fee=$9, total=$10, tax_amount=$11, promo_code=$12, updated_at=now()${newAddress ? ', address = $13::jsonb' : ''} where id = $1`,
    [o.id, pricing.fullPriceGoods, pricing.saleSavings, pricing.bundle, pricing.loyalty, pricing.promo, pricing.goodsTotal, pricing.delivery, pricing.codFee, pricing.total, pricing.tax,
     pricing.promoCode, ...(newAddress ? [JSON.stringify(newAddress)] : [])]);
  if (refundDiff > 0) await refundPrepaid(q, o, refundDiff, actor, 'Order amended - reduced total', false);
  const msg = `Order ${o.order_no} was amended at your request. New total: ${fmt(pricing.total, o.currency as Currency)} (tax included ${fmt(pricing.tax, o.currency as Currency)}).${refundDiff > 0 && o.payment_method === 'card' ? ` ${fmt(refundDiff, o.currency as Currency)} will be refunded to your card.` : ''}`;
  await notifyCustomer(q, { userId: o.user_id, email: o.contact_email, mobile: o.contact_phone, orderNo: o.order_no, subject: `Order ${o.order_no} amended`, body: msg });
  await q.query(`insert into order_status_history(order_id,from_status,to_status,actor_user_id,actor_label,note) values ($1,$2,$2,$3,$4,$5)`,
    [o.id, o.status, actor.id, actor.label, `Order amended. New total ${fmt(pricing.total, o.currency as Currency)}`]);
  o.total = pricing.total;
}

/* ----------------------------------------------------------------------------------------------- cancellation (A13) */
export async function cancelByCustomer(user: SessionUser, orderNo: string, reason: string) {
  const d = await db(); const rules = await getRules();
  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (o.user_id !== user.id) throw new HttpError(404, 'Order not found');
    if (!CUSTOMER_CANCELLABLE.includes(o.status)) {
      throw new HttpError(409, 'This order is already being prepared or has been dispatched, so it can no longer be cancelled online. Please contact Maison Sole and we will help.');
    }
    await cancelTx(q, o, rules, { id: user.id, label: `${user.fullName} (customer)` }, reason || 'Cancelled by customer', 'customer');
  });
}
export async function cancelByStaff(staff: SessionUser, orderNo: string, reason: string) {
  const d = await db(); const rules = await getRules();
  if (!reason.trim()) throw new HttpError(422, 'Enter a reason for the cancellation', { reason: 'Required' });
  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (!canMove(staff.role, 'cancelled')) throw new HttpError(403, 'Only order handlers and administrators can cancel orders.');
    if (!['awaiting_confirmation', 'confirmed', 'picking_packing'].includes(o.status)) throw new HttpError(409, 'Orders that have been dispatched cannot be cancelled. Use the delivery or returns flow.');
    await cancelTx(q, o, rules, staffActor(staff), reason.trim(), 'staff');
  });
}

/* ----------------------------------------------------------------------------------------------- processing stages (A11) */
export interface AdvanceInput { to: OrderStatus; courier?: string; trackingNo?: string; reason?: string; cashCollected?: boolean }

export async function advanceOrder(staff: SessionUser, orderNo: string, input: AdvanceInput) {
  const d = await db(); const rules = await getRules(); const actor = staffActor(staff);
  const to = input.to;
  if (to === 'confirmed') throw new HttpError(422, 'Orders are confirmed by recording a contact outcome with the customer.');
  if (to === 'cancelled') return cancelByStaff(staff, orderNo, input.reason ?? '');
  if (['return_requested', 'return_received', 'refunded'].includes(to)) throw new HttpError(422, 'Use the returns actions for return stages.');
  if (!canMove(staff.role, to)) throw new HttpError(403, `Your role cannot move an order to "${STATUS_LABEL[to]}".`);

  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (!TRANSITIONS[o.status as OrderStatus].includes(to)) {
      throw new HttpError(409, `An order cannot move from "${STATUS_LABEL[o.status as OrderStatus]}" to "${STATUS_LABEL[to]}". Staff can only move an order to the next valid stage.`);
    }
    if (to === 'dispatched') {
      const items = await itemsOf(q, o.id);
      if (!items.every((i) => i.picked)) throw new HttpError(422, 'Every item must be ticked off the pick list before dispatch.', { picked: 'Pick all items first' });
      if (!o.invoice_printed) throw new HttpError(422, 'Print the invoice and packing slip before dispatch.', { invoice: 'Print documents first' });
      const courier = input.courier?.trim(); const tracking = input.trackingNo?.trim();
      const f: Record<string, string> = {};
      if (!courier) f.courier = 'Enter the courier name';
      if (!tracking) f.trackingNo = 'Enter the tracking number';
      if (Object.keys(f).length) throw new HttpError(422, 'Courier and tracking number are required', f);
      await setStatus(q, o, 'dispatched', actor, `Courier ${courier}, tracking ${tracking}`, { courier, tracking_no: tracking }, `Courier: ${courier}. Tracking number: ${tracking}.`);
    } else if (to === 'delivered') {
      if (o.payment_method === 'cod') {
        if (!input.cashCollected) throw new HttpError(422, 'Record that the cash was collected at delivery.', { cashCollected: 'Confirm the cash collected' });
        await paymentEvent(q, o, 'cod_collected', Number(o.total), actor, 'Cash collected by courier');
        await q.query(`update orders set payment_status = 'cod_collected' where id = $1`, [o.id]);
      }
      await setStatus(q, o, 'delivered', actor, 'Delivered', { delivered_at: new Date().toISOString() },
        `You can return unworn items within ${rules.returnDays} days from your order history.`);
    } else if (to === 'not_delivered') {
      const reason = input.reason?.trim();
      if (!reason) throw new HttpError(422, 'Record the reason the delivery failed.', { reason: 'Required' });
      const attempts = Number(o.delivery_attempts) + 1;
      await setStatus(q, o, 'not_delivered', actor, `Attempt ${attempts} failed: ${reason}`, { delivery_attempts: attempts, not_delivered_reason: reason }, `Reason: ${reason}.`);
    } else if (to === 'out_for_delivery') {
      if (o.status === 'not_delivered' && Number(o.delivery_attempts) >= 1 + rules.extraDeliveryAttempts) {
        throw new HttpError(409, `All delivery attempts (${1 + rules.extraDeliveryAttempts}) have been used. Mark the order as returned to sender.`);
      }
      await setStatus(q, o, 'out_for_delivery', actor, o.status === 'not_delivered' ? 'Re-attempt' : null);
    } else if (to === 'returned_to_sender') {
      if (Number(o.delivery_attempts) < 1 + rules.extraDeliveryAttempts) {
        throw new HttpError(409, `Up to ${rules.extraDeliveryAttempts} further delivery attempts are allowed before an order is returned to sender.`);
      }
      const items = await itemsOf(q, o.id);
      for (const it of items) await moveStock(q, rules.lowStockThreshold, { variantId: it.variant_id, dOnHand: it.qty, dReserved: 0, event: 'returned_to_sender', reason: 'Returned to sender after failed deliveries', orderNo, actor });
      await refundPrepaid(q, o, Number(o.total), actor, 'Returned to sender', true);
      await setStatus(q, o, 'returned_to_sender', actor, 'Returned to sender after failed delivery attempts. Stock restored.');
    } else {
      await setStatus(q, o, to, actor, null);
    }
  });
}

export async function togglePicked(staff: SessionUser, orderNo: string, itemId: number, picked: boolean) {
  const d = await db();
  if (!canMove(staff.role, 'picking_packing')) throw new HttpError(403, 'Only warehouse staff can pick orders.');
  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (o.status !== 'picking_packing') throw new HttpError(409, 'Items can only be ticked while the order is in Picking / Packing.');
    await q.query(`update order_items set picked = $3 where id = $2 and order_id = $1`, [o.id, itemId, picked]);
  });
}
export async function markDocumentsPrinted(staff: SessionUser, orderNo: string) {
  const d = await db();
  if (!canMove(staff.role, 'picking_packing')) throw new HttpError(403, 'Only warehouse staff can print dispatch documents.');
  await d.query(`update orders set invoice_printed = true, updated_at = now() where order_no = $1 and status = 'picking_packing'`, [orderNo]);
}
export async function markPaymentReceived(staff: SessionUser, orderNo: string) {
  const d = await db(); const actor = staffActor(staff);
  if (!['order_handler', 'admin'].includes(staff.role)) throw new HttpError(403, 'Only order handlers can record payments.');
  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (o.payment_method !== 'bank_transfer') throw new HttpError(409, 'Only bank-transfer orders need a payment to be recorded.');
    if (o.payment_status !== 'pending') throw new HttpError(409, 'Payment has already been recorded.');
    if (!['awaiting_confirmation', 'confirmed', 'picking_packing'].includes(o.status)) throw new HttpError(409, 'This order is no longer open.');
    await paymentEvent(q, o, 'bank_received', Number(o.total), actor, 'Bank transfer received');
    await q.query(`update orders set payment_status = 'paid', updated_at = now() where id = $1`, [o.id]);
    await q.query(`insert into order_status_history(order_id,from_status,to_status,actor_user_id,actor_label,note) values ($1,$2,$2,$3,$4,'Bank transfer payment received')`, [o.id, o.status, actor.id, actor.label]);
  });
}

/* ----------------------------------------------------------------------------------------------- returns (A13) */
export interface ReturnRequestInput { items: { orderItemId: number; qty: number }[]; reasonCode: 'faulty' | 'incorrect' | 'size' | 'changed_mind' | 'other'; reasonText?: string; saleResolution?: 'exchange' | 'store_credit' }

export async function requestReturn(user: SessionUser, orderNo: string, input: ReturnRequestInput) {
  const d = await db(); const rules = await getRules();
  await d.tx(async (q) => {
    const o = await lockOrder(q, orderNo);
    if (o.user_id !== user.id) throw new HttpError(404, 'Order not found');
    if (o.status !== 'delivered') throw new HttpError(409, 'Returns can only be requested for delivered orders.');
    const days = (Date.now() - new Date(o.delivered_at).getTime()) / 864e5;
    if (days > rules.returnDays) throw new HttpError(409, `The ${rules.returnDays}-day return window for this order has closed.`);
    const items = await itemsOf(q, o.id);
    const prior = (await q.query<any>(`select ri.order_item_id, sum(ri.qty)::int n from return_items ri join returns r on r.id = ri.return_id where r.order_id = $1 and r.status <> 'rejected' group by 1`, [o.id])).rows;
    const picked = input.items.filter((i) => i.qty > 0);
    if (!picked.length) throw new HttpError(422, 'Choose at least one item to return.');
    let hasSale = false;
    for (const p of picked) {
      const it = items.find((x) => x.id === p.orderItemId);
      if (!it) throw new HttpError(422, 'That item is not part of this order.');
      if (!it.returnable) throw new HttpError(422, `${it.name} cannot be returned for hygiene reasons (pierced jewellery).`);
      const already = prior.find((x) => x.order_item_id === it.id)?.n ?? 0;
      if (p.qty > it.qty - already) throw new HttpError(422, `You can return at most ${it.qty - already} of ${it.name}.`);
      if (it.is_sale) hasSale = true;
    }
    const resolution = hasSale ? (input.saleResolution ?? 'store_credit') : 'refund';
    const rid = (await q.query<any>(`insert into returns(order_id, reason_code, reason_text, resolution) values ($1,$2,$3,$4) returning id`,
      [o.id, input.reasonCode, input.reasonText?.trim() || null, resolution])).rows[0].id;
    for (const p of picked) await q.query(`insert into return_items(return_id, order_item_id, qty) values ($1,$2,$3)`, [rid, p.orderItemId, p.qty]);
    await setStatus(q, o, 'return_requested', { id: user.id, label: `${user.fullName} (customer)` }, `Return requested: ${input.reasonCode}`, {}, 'Please post the items back unworn, in the original packaging.');
    await notifyStaff(q, { subject: `Return requested for ${o.order_no}`, body: `${user.fullName} wants to return ${picked.length} item line(s). Reason: ${input.reasonCode}.`, orderNo: o.order_no });
  });
}

export async function receiveReturn(staff: SessionUser, returnId: number, conditions: { returnItemId: number; condition: 'resellable' | 'damaged' }[]) {
  const d = await db(); const rules = await getRules(); const actor = staffActor(staff);
  if (!canMove(staff.role, 'return_received')) throw new HttpError(403, 'Only warehouse staff can receive returns.');
  await d.tx(async (q) => {
    const r = (await q.query<any>(`select * from returns where id = $1 for update`, [returnId])).rows[0];
    if (!r) throw new HttpError(404, 'Return not found');
    if (r.status !== 'requested') throw new HttpError(409, 'This return has already been processed.');
    const o = await lockOrder(q, (await q.query<any>(`select order_no from orders where id = $1`, [r.order_id])).rows[0].order_no);
    const ris = (await q.query<any>(`select ri.*, oi.variant_id from return_items ri join order_items oi on oi.id = ri.order_item_id where ri.return_id = $1`, [returnId])).rows;
    for (const ri of ris) {
      const c = conditions.find((x) => x.returnItemId === ri.id);
      if (!c) throw new HttpError(422, 'Record the condition of every returned item.');
      await q.query(`update return_items set condition = $2 where id = $1`, [ri.id, c.condition]);
      if (c.condition === 'resellable') {
        await moveStock(q, rules.lowStockThreshold, { variantId: ri.variant_id, dOnHand: ri.qty, dReserved: 0, event: 'return_received', reason: 'Return received in resellable condition', orderNo: o.order_no, actor });
      }
    }
    await q.query(`update returns set status = 'received', received_at = now(), processed_by = $2 where id = $1`, [returnId, staff.id]);
    await setStatus(q, o, 'return_received', actor, 'Return received and inspected');
  });
}

export async function rejectReturn(staff: SessionUser, returnId: number, note: string) {
  const d = await db(); const actor = staffActor(staff);
  if (!['order_handler', 'admin'].includes(staff.role)) throw new HttpError(403, 'Only order handlers can reject returns.');
  if (!note.trim()) throw new HttpError(422, 'Enter a reason for rejecting the return', { note: 'Required' });
  await d.tx(async (q) => {
    const r = (await q.query<any>(`select * from returns where id = $1 for update`, [returnId])).rows[0];
    if (!r || r.status !== 'requested') throw new HttpError(409, 'This return cannot be rejected.');
    const o = await lockOrder(q, (await q.query<any>(`select order_no from orders where id = $1`, [r.order_id])).rows[0].order_no);
    await q.query(`update returns set status = 'rejected', processed_by = $2 where id = $1`, [returnId, staff.id]);
    await setStatus(q, o, 'delivered', actor, `Return rejected: ${note.trim()}`, {}, `Your return request was not accepted: ${note.trim()}`);
  });
}

/** Refund rules (A13): full-price items go back to the original payment method; sale items are exchanged or become store credit;
 *  the delivery charge is refunded only when the item is faulty or incorrect. */
export async function refundReturn(staff: SessionUser, returnId: number) {
  const d = await db(); const rules = await getRules(); const actor = staffActor(staff);
  if (!canMove(staff.role, 'refunded')) throw new HttpError(403, 'Only order handlers can process refunds.');
  await d.tx(async (q) => {
    const r = (await q.query<any>(`select * from returns where id = $1 for update`, [returnId])).rows[0];
    if (!r) throw new HttpError(404, 'Return not found');
    if (r.status !== 'received') throw new HttpError(409, 'The return must be received before it can be refunded.');
    const o = await lockOrder(q, (await q.query<any>(`select order_no from orders where id = $1`, [r.order_id])).rows[0].order_no);
    const ris = (await q.query<any>(`select ri.*, oi.qty oqty, oi.line_total, oi.discount_alloc, oi.is_sale from return_items ri join order_items oi on oi.id = ri.order_item_id where ri.return_id = $1`, [returnId])).rows;
    let cash = 0; let credit = 0;
    for (const ri of ris) {
      const share = r2(((Number(ri.line_total) - Number(ri.discount_alloc)) * ri.qty) / ri.oqty);
      if (ri.is_sale) { if (r.resolution === 'store_credit') credit = r2(credit + share); }
      else cash = r2(cash + share);
    }
    const priorDeliveryRefund = (await q.query<any>(`select count(*)::int n from returns where order_id = $1 and refund_method like '%delivery%'`, [o.id])).rows[0].n;
    let deliveryRefunded = false;
    if (['faulty', 'incorrect'].includes(r.reason_code) && cash > 0 && !priorDeliveryRefund) { cash = r2(cash + Number(o.delivery_fee)); deliveryRefunded = true; }
    const methodParts: string[] = [];
    if (cash > 0) { await refundPrepaid(q, o, cash, actor, `Return #${returnId}`, false); methodParts.push(o.payment_method === 'card' ? 'original card' : 'original payment method (manual)'); }
    if (credit > 0) {
      const pkr = o.currency === 'GBP' ? r2((credit / rules.fxMarginMultiplier) * Number(o.pkr_per_gbp)) : credit;
      await q.query(`update users set store_credit_pkr = store_credit_pkr + $2 where id = $1`, [o.user_id, pkr]);
      await paymentEvent(q, o, 'store_credit', credit, actor, `Store credit issued (Rs ${pkr.toFixed(2)})`);
      methodParts.push('store credit');
    }
    if (r.resolution === 'exchange') methodParts.push('exchange');
    if (deliveryRefunded) methodParts.push('delivery refunded');
    await q.query(`update returns set status = 'refunded', refunded_at = now(), refund_amount = $2, refund_method = $3, processed_by = $4 where id = $1`,
      [returnId, r2(cash + credit), methodParts.join(' + ') || 'none', staff.id]);
    const cur = o.currency as Currency;
    await setStatus(q, o, 'refunded', actor, `Return #${returnId} settled`, {},
      r.resolution === 'exchange' ? 'We will arrange your exchange.' : `Refund: ${fmt(r2(cash + credit), cur)} (${methodParts.join(', ')}).`);
  });
}

/* ----------------------------------------------------------------------------------------------- automatic rules */
/** Cancels orders not confirmed in time (24h / 48h bank transfer), unpaid bank-transfer orders after 48h, and tidies expired sessions/carts. */
export async function sweepOrders(): Promise<{ cancelled: number }> {
  const d = await db(); const rules = await getRules();
  const due = (await d.query<{ order_no: string; reason: string }>(
    `select order_no, case when payment_method = 'bank_transfer' and payment_status = 'pending' and payment_due_at < now()
                           then 'Bank transfer not received within ' || $1 || ' hours'
                           else 'Not confirmed with the customer within the allowed time' end as reason
     from orders
     where (status = 'awaiting_confirmation' and confirm_deadline < now())
        or (status in ('awaiting_confirmation','confirmed') and payment_method = 'bank_transfer' and payment_status = 'pending' and payment_due_at < now())`,
    [String(rules.bankTransferHours)])).rows;
  let cancelled = 0;
  for (const x of due) {
    try {
      await d.tx(async (q) => {
        const o = await lockOrder(q, x.order_no);
        if (!['awaiting_confirmation', 'confirmed'].includes(o.status)) return;
        await cancelTx(q, o, rules, SYSTEM, x.reason, 'system (automatic)');
        cancelled++;
      });
    } catch (e) { console.error('sweep failed for', x.order_no, e); }
  }
  await d.query(`delete from checkout_sessions where expires_at < now() - interval '1 day'`);
  await d.query(`delete from cart_items where updated_at < now() - ($1 || ' days')::interval`, [String(rules.cartDays)]);
  await d.query(`delete from auth_tokens where expires_at < now() - interval '1 day'`);
  return { cancelled };
}

export { fmtDate };

let lastSweep = 0;
/** Throttled sweep, called opportunistically from staff pages and polling so automatic cancellations never wait for a cron tick. */
export async function maybeSweep() {
  if (Date.now() - lastSweep < 30_000) return;
  lastSweep = Date.now();
  try { await sweepOrders(); } catch (e) { console.error('maybeSweep failed', e); }
}
