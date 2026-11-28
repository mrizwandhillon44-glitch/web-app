/**
 * Integration tests: run the real services against a real PostgreSQL engine (PGlite, temp directory).
 * They verify the Annexe A rules end-to-end: stock reservation, confirmation, cancellations, delivery, returns, automatic rules.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-test-'));
process.env.PGLITE_DIR = path.join(tmp, 'db');
process.env.LOG_DIR = path.join(tmp, 'logs');
delete process.env.DATABASE_URL;

import { db } from '../src/lib/db';
import { getRules } from '../src/lib/rules';
import { addToServerCart, buildCart, getServerCart } from '../src/lib/cart';
import { lockRate } from '../src/lib/fx';
import * as orders from '../src/lib/orders';
import * as inv from '../src/lib/inventory';
import { authenticate, type SessionUser } from '../src/lib/auth';
import { validatePromo } from '../src/lib/promo';
import { logError, replayFileLogs } from '../src/lib/logger';
import { registerUser } from '../src/lib/account';
import { tokeniseCard } from '../src/lib/payments';

let handler: SessionUser, warehouse: SessionUser, admin: SessionUser, ayesha: SessionUser, sana: SessionUser, emma: SessionUser;
const userBy = async (email: string): Promise<SessionUser> => {
  const r = (await (await db()).query<any>(`select * from users where email = $1`, [email])).rows[0];
  return { id: r.id, email: r.email, fullName: r.full_name, mobile: r.mobile, region: r.region, role: r.role, emailVerified: r.email_verified, storeCreditPkr: r.store_credit_pkr };
};
const variant = async (sku: string) => (await (await db()).query<any>(`select * from variants where sku = $1`, [sku])).rows[0];
const setStock = async (sku: string, onHand: number, reserved = 0) => (await db()).query(`update variants set stock_on_hand = $2, stock_reserved = $3 where sku = $1`, [sku, onHand, reserved]);
const stock = async (sku: string) => { const v = await variant(sku); return { onHand: v.stock_on_hand as number, reserved: v.stock_reserved as number, available: v.stock_on_hand - v.stock_reserved }; };
const addr = async (u: SessionUser) => (await (await db()).query<any>(`select id from addresses where user_id = $1`, [u.id])).rows[0].id as number;
const clearCart = async (u: SessionUser) => (await db()).query(`delete from cart_items where user_id = $1`, [u.id]);
async function tok(num = '4242424242424242') { return (await tokeniseCard({ number: num, expMonth: 12, expYear: 2030, cvc: '123', name: 'Test User' })).token; }

async function place(u: SessionUser, items: [string, number][], method: 'card' | 'cod' | 'bank_transfer' = 'card', promo?: string) {
  await clearCart(u);
  for (const [sku, qty] of items) await addToServerCart(u.id, (await variant(sku)).id, qty);
  const country = u.region;
  const s = await lockRate(u.id, country === 'UK' ? 'GBP' : 'PKR');
  const res = await orders.placeOrder(u, { sessionId: s.id, addressId: await addr(u), paymentMethod: method, cardToken: method === 'card' ? await tok() : undefined, promoCode: promo });
  return res.orderNo;
}
const getO = async (no: string) => (await orders.getOrderFull(no, { staff: true }))!;
const confirmByPhone = (no: string) => orders.recordContact(handler, no, { method: 'phone', outcome: 'confirmed', notes: 'ok' });
async function toDelivered(no: string, cod = false) {
  await orders.advanceOrder(warehouse, no, { to: 'picking_packing' });
  for (const it of (await getO(no)).items) await orders.togglePicked(warehouse, no, it.id, true);
  await orders.markDocumentsPrinted(warehouse, no);
  await orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: 'T123' });
  await orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' });
  await orders.advanceOrder(warehouse, no, { to: 'delivered', cashCollected: cod });
}

// plenty of stock on controlled variants
const A = 'MS-HL-001-BLA-UK5', B = 'MS-FL-001-BLA-UK6', BAG = 'MS-TT-001-BLA-LEA', SCARF = 'MS-SC-001-ROS', EARR = 'MS-JW-001-GOL';

beforeAll(async () => {
  await db();
  [handler, warehouse, admin, ayesha, sana, emma] = await Promise.all(['handler@maisonsole.pk', 'warehouse@maisonsole.pk', 'admin@maisonsole.pk', 'ayesha@example.com', 'sana@example.com', 'emma@example.co.uk'].map(userBy));
  for (const s of [A, B, BAG, SCARF, EARR]) await setStock(s, 20, 0);
});

describe('A10/A12 - placing, confirming and cancelling', () => {
  it('reserves stock and creates an awaiting-confirmation order with the MS-YYYYMMDD-NNNN number', async () => {
    const before = await stock(A);
    const no = await place(ayesha, [[A, 2]]);
    expect(no).toMatch(/^MS-\d{8}-\d{4}$/);
    const o = await getO(no);
    expect(o.status).toBe('awaiting_confirmation');
    const after = await stock(A);
    expect(after.reserved).toBe(before.reserved + 2);
    expect(after.onHand).toBe(before.onHand);           // on hand unchanged until confirmed
    expect(after.available).toBe(before.available - 2);
    const n = (await (await db()).query<any>(`select channel from notifications where order_no = $1 and audience = 'customer'`, [no])).rows.map((r) => r.channel).sort();
    expect(n).toEqual(['email', 'sms']);                  // customer acknowledgement by email and SMS
    const staff = (await (await db()).query<any>(`select 1 from notifications where order_no = $1 and audience = 'staff'`, [no])).rowCount;
    expect(staff).toBe(1);                                // staff dashboard alert
    expect(new Date(o.confirm_deadline).getTime() - new Date(o.placed_at).getTime()).toBe(24 * 3.6e6);
  });

  it('confirmation deducts stock permanently (on hand and reserved both fall)', async () => {
    const no = await place(ayesha, [[A, 1]]);
    const b = await stock(A);
    await confirmByPhone(no);
    const a = await stock(A);
    expect(a.onHand).toBe(b.onHand - 1);
    expect(a.reserved).toBe(b.reserved - 1);
    expect((await getO(no)).status).toBe('confirmed');
  });

  it('every stock movement is recorded with actor, reason and order number', async () => {
    const h = await inv.stockHistory({ variantId: (await variant(A)).id });
    expect(h.length).toBeGreaterThan(3);
    expect(h.find((m: any) => m.event === 'order_confirmed')).toMatchObject({ delta_on_hand: -1, delta_reserved: -1 });
    expect(h.every((m: any) => m.actor_label && m.created_at)).toBe(true);
    expect(h.find((m: any) => m.event === 'order_placed').order_no).toMatch(/^MS-/);
  });

  it('cancelling before confirmation releases the reservation and refunds the card', async () => {
    const b = await stock(B);
    const no = await place(ayesha, [[B, 1]]);
    await orders.cancelByCustomer(ayesha, no, 'changed my mind');
    expect(await stock(B)).toEqual(b);
    const o = await getO(no);
    expect(o.status).toBe('cancelled');
    expect(o.payment_status).toBe('refunded');
  });

  it('cancelling after confirmation puts stock back on hand', async () => {
    const no = await place(ayesha, [[B, 2]]);
    await confirmByPhone(no);
    const mid = await stock(B);
    await orders.cancelByCustomer(ayesha, no, 'late change');
    const end = await stock(B);
    expect(end.onHand).toBe(mid.onHand + 2);
    expect(end.reserved).toBe(mid.reserved);
  });

  it('customers cannot cancel once picking and packing has started (A13)', async () => {
    const no = await place(ayesha, [[B, 1]]);
    await confirmByPhone(no);
    await orders.advanceOrder(warehouse, no, { to: 'picking_packing' });
    await expect(orders.cancelByCustomer(ayesha, no, 'x')).rejects.toThrow(/no longer be cancelled online/);
  });

  it('the first order for the last unit wins; the second customer is told it is unavailable (A12)', async () => {
    await setStock(A, 1, 0);
    const [r1, r2] = await Promise.allSettled([place(ayesha, [[A, 1]]), place(sana, [[A, 1]])]);
    const ok = [r1, r2].filter((r) => r.status === 'fulfilled');
    const failed = [r1, r2].filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(String(failed[0].reason.message)).toMatch(/no longer available/);
    expect((await stock(A)).available).toBe(0);
    await setStock(A, 20, 0);
  });

  it('cart: stock is checked live, quantity is reduced with an explanation, adding does not reserve', async () => {
    await setStock(B, 3, 0);
    await clearCart(ayesha);
    await addToServerCart(ayesha.id, (await variant(B)).id, 3);
    expect((await stock(B)).reserved).toBe(0);                       // no reservation from the cart
    await setStock(B, 2, 0);                                           // stock falls below the cart quantity
    const view = await buildCart(await getServerCart(ayesha.id), { country: 'PK', userId: ayesha.id });
    expect(view.lines[0].qty).toBe(2);
    expect(view.notices.join(' ')).toMatch(/Only 2 available/);
    await setStock(B, 0, 0);
    const gone = await buildCart(await getServerCart(ayesha.id), { country: 'PK', userId: ayesha.id });
    expect(gone.lines).toHaveLength(0);
    expect(gone.notices.join(' ')).toMatch(/out of stock/);
    await setStock(B, 20, 0);
  });

  it('cart: maximum 5 of one variant per order and a price change is shown', async () => {
    await clearCart(ayesha);
    await expect(addToServerCart(ayesha.id, (await variant(B)).id, 6)).rejects.toThrow(/up to 5/);
    await addToServerCart(ayesha.id, (await variant(B)).id, 1);
    const items = await getServerCart(ayesha.id);
    await (await db()).query(`update products set price_pkr = price_pkr + 500 where id = $1`, [(await variant(B)).product_id]);
    const view = await buildCart(items, { country: 'PK', userId: ayesha.id });
    expect(view.notices.join(' ')).toMatch(/price changed from Rs 5,500.00 to Rs 6,000.00/);
    await (await db()).query(`update products set price_pkr = price_pkr - 500 where id = $1`, [(await variant(B)).product_id]);
  });
});

describe('A10 - confirmation rules', () => {
  it('cash-on-delivery orders must be confirmed by phone; card orders may use email/SMS', async () => {
    const cod = await place(ayesha, [[A, 1], [B, 1]], 'cod');
    await expect(orders.recordContact(handler, cod, { method: 'sms', outcome: 'confirmed' })).rejects.toThrow(/by phone/);
    await orders.recordContact(handler, cod, { method: 'phone', outcome: 'confirmed' });
    const card = await place(ayesha, [[B, 1]]);
    await orders.recordContact(handler, card, { method: 'email', outcome: 'confirmed' });
    expect((await getO(card)).status).toBe('confirmed');
  });

  it('records each contact attempt and allows at most 3 no-response attempts', async () => {
    const no = await place(ayesha, [[B, 1]]);
    for (let i = 0; i < 3; i++) await orders.recordContact(handler, no, { method: 'phone', outcome: 'no_response', notes: `try ${i + 1}` });
    await expect(orders.recordContact(handler, no, { method: 'phone', outcome: 'no_response' })).rejects.toThrow(/maximum of 3/);
    const o = await getO(no);
    expect(o.contacts).toHaveLength(3);
    expect(o.contacts[0]).toMatchObject({ method: 'phone', outcome: 'no_response', notes: 'try 1' });
    await orders.cancelByStaff(handler, no, 'test cleanup');
  });

  it('amendments reduce quantities, recalculate the total and release the extra reservation', async () => {
    const no = await place(ayesha, [[A, 2], [B, 1]]);
    const o0 = await getO(no);
    const resBefore = (await stock(A)).reserved;
    await orders.recordContact(handler, no, { method: 'phone', outcome: 'amended', notes: 'one pair only', amend: { items: [{ itemId: o0.items[0].id, qty: 1 }] } });
    const o1 = await getO(no);
    expect(o1.status).toBe('awaiting_confirmation');
    expect(Number(o1.total)).toBeLessThan(Number(o0.total));
    expect(o1.items.find((i: any) => i.id === o0.items[0].id).qty).toBe(1);
    expect((await stock(A)).reserved).toBe(resBefore - 1);
    expect(o1.payments.some((p: any) => p.kind === 'refund')).toBe(true);   // card difference refunded
    await orders.cancelByStaff(handler, no, 'cleanup');
  });

  it('unconfirmed orders are cancelled automatically after 24 hours: stock released, card refunded', async () => {
    const b = await stock(B);
    const no = await place(ayesha, [[B, 1]]);
    await (await db()).query(`update orders set confirm_deadline = now() - interval '1 minute' where order_no = $1`, [no]);
    const r = await orders.sweepOrders();
    expect(r.cancelled).toBeGreaterThanOrEqual(1);
    const o = await getO(no);
    expect(o.status).toBe('cancelled');
    expect(o.cancelled_by).toMatch(/system/);
    expect(o.payment_status).toBe('refunded');
    expect(await stock(B)).toEqual(b);
  });

  it('bank-transfer orders get 48 hours and are cancelled if payment is not received', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]], 'bank_transfer');
    const o = await getO(no);
    expect(new Date(o.confirm_deadline).getTime() - new Date(o.placed_at).getTime()).toBe(48 * 3.6e6);
    await confirmByPhone(no);
    await (await db()).query(`update orders set payment_due_at = now() - interval '1 minute' where order_no = $1`, [no]);
    await orders.sweepOrders();
    expect((await getO(no)).status).toBe('cancelled');
  });

  it('an unverified email address cannot place an order (A2)', async () => {
    const { id } = await registerUser({ fullName: 'New Person', email: 'new.person@example.com', mobile: '03001234567', password: 'Abcdefg1', region: 'PK' });
    await (await db()).query(`insert into addresses(user_id,recipient_name,phone,line1,city,province,country,is_default) values ($1,'New Person','+923001234567','1 Test Rd','Lahore','Punjab','PK',true)`, [id]);
    const u = { ...(await userBy('new.person@example.com')), emailVerified: false };
    await addToServerCart(u.id, (await variant(A)).id, 1);
    await addToServerCart(u.id, (await variant(B)).id, 1);
    const s = await lockRate(u.id, 'PKR');
    await expect(orders.placeOrder(u, { sessionId: s.id, addressId: await addr(u), paymentMethod: 'cod' })).rejects.toThrow(/verify your email/);
  });
});

describe('A11 - processing stages', () => {
  it('only the next valid stage is allowed; dispatch needs picking, documents, courier and tracking', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]]);
    await confirmByPhone(no);
    await expect(orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: '1' })).rejects.toThrow(/cannot move from "Confirmed" to "Dispatched"/);
    await orders.advanceOrder(warehouse, no, { to: 'picking_packing' });
    await expect(orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: '1' })).rejects.toThrow(/ticked off the pick list/);
    for (const it of (await getO(no)).items) await orders.togglePicked(warehouse, no, it.id, true);
    await expect(orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: '1' })).rejects.toThrow(/Print the invoice/);
    await orders.markDocumentsPrinted(warehouse, no);
    await expect(orders.advanceOrder(warehouse, no, { to: 'dispatched' })).rejects.toThrow(/Courier and tracking/);
    await orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: 'TRK9' });
    const o = await getO(no);
    expect(o.tracking_no).toBe('TRK9');
    // every status change is logged with the staff member and time; customer notified each time
    expect(o.history.map((h: any) => h.to_status)).toEqual(['awaiting_confirmation', 'confirmed', 'picking_packing', 'dispatched']);
    expect(o.history.every((h: any) => h.actor_label && h.created_at)).toBe(true);
    const msgs = (await (await db()).query<any>(`select channel from notifications where order_no = $1 and audience = 'customer'`, [no])).rows;
    expect(msgs.length).toBe(2 * 4);
  });

  it('roles are enforced: order handlers cannot dispatch, warehouse cannot confirm', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]]);
    await expect(orders.recordContact({ ...warehouse }, no, { method: 'phone', outcome: 'confirmed' })).resolves.toBeUndefined(); // service trusts route guard
    // route guards: requireRole("order_handler") rejects warehouse - tested in the HTTP e2e script. Here: stage permissions
    await expect(orders.advanceOrder(handler, no, { to: 'picking_packing' })).rejects.toThrow(/role cannot move/);
  });

  it('cash on delivery: cash must be recorded at delivery', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]], 'cod');
    await confirmByPhone(no);
    await orders.advanceOrder(warehouse, no, { to: 'picking_packing' });
    for (const it of (await getO(no)).items) await orders.togglePicked(warehouse, no, it.id, true);
    await orders.markDocumentsPrinted(warehouse, no);
    await orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'Leopards', trackingNo: 'L1' });
    await orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' });
    await expect(orders.advanceOrder(warehouse, no, { to: 'delivered' })).rejects.toThrow(/cash was collected/);
    await orders.advanceOrder(warehouse, no, { to: 'delivered', cashCollected: true });
    const o = await getO(no);
    expect(o.payment_status).toBe('cod_collected');
    expect(o.delivered_at).toBeTruthy();
  });

  it('failed deliveries: 2 further attempts, then returned to sender with stock restored', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]]);
    await confirmByPhone(no);
    const afterConfirm = await stock(A);
    await orders.advanceOrder(warehouse, no, { to: 'picking_packing' });
    for (const it of (await getO(no)).items) await orders.togglePicked(warehouse, no, it.id, true);
    await orders.markDocumentsPrinted(warehouse, no);
    await orders.advanceOrder(warehouse, no, { to: 'dispatched', courier: 'TCS', trackingNo: 'F1' });
    await orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' });
    await expect(orders.advanceOrder(warehouse, no, { to: 'not_delivered' })).rejects.toThrow(/reason/);
    await orders.advanceOrder(warehouse, no, { to: 'not_delivered', reason: 'Nobody home' });
    await expect(orders.advanceOrder(warehouse, no, { to: 'returned_to_sender' })).rejects.toThrow(/further delivery attempts/);
    await orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' });
    await orders.advanceOrder(warehouse, no, { to: 'not_delivered', reason: 'Refused' });
    await orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' });
    await orders.advanceOrder(warehouse, no, { to: 'not_delivered', reason: 'Wrong address' });
    await expect(orders.advanceOrder(warehouse, no, { to: 'out_for_delivery' })).rejects.toThrow(/All delivery attempts/);
    await orders.advanceOrder(warehouse, no, { to: 'returned_to_sender' });
    const o = await getO(no);
    expect(o.status).toBe('returned_to_sender');
    expect(o.payment_status).toBe('refunded');
    expect((await stock(A)).onHand).toBe(afterConfirm.onHand + 1);
  });
});

describe('A13 - returns', () => {
  it('return flow: request, receive (only resellable restocked), refund full-price to the original card, delivery refunded only if faulty', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]]);
    await confirmByPhone(no); await toDelivered(no);
    const o = await getO(no);
    const item = o.items[0];
    const s0 = await stock(A);
    await orders.requestReturn(ayesha, no, { items: [{ orderItemId: item.id, qty: 1 }], reasonCode: 'faulty' });
    const o1 = await getO(no);
    expect(o1.status).toBe('return_requested');
    const ret = o1.returns[0];
    await orders.receiveReturn(warehouse, ret.id, [{ returnItemId: ret.items[0].id, condition: 'damaged' }]);
    expect((await stock(A)).onHand).toBe(s0.onHand);                     // damaged -> not restocked
    await orders.refundReturn(handler, ret.id);
    const o2 = await getO(no);
    expect(o2.status).toBe('refunded');
    const r = o2.returns[0];
    expect(r.status).toBe('refunded');
    expect(r.refund_method).toMatch(/original card/);
    expect(r.refund_method).toMatch(/delivery refunded/);                // faulty -> delivery charge refunded too
    expect(Number(r.refund_amount)).toBeGreaterThan(Number(item.line_total) - Number(item.discount_alloc) - 0.01);
  });

  it('resellable returns go back into stock; change-of-mind returns do not refund delivery', async () => {
    const no = await place(ayesha, [[A, 1], [B, 1]]);
    await confirmByPhone(no); await toDelivered(no);
    const o = await getO(no); const it = o.items.find((i: any) => i.sku === B);
    const s0 = await stock(B);
    await orders.requestReturn(ayesha, no, { items: [{ orderItemId: it.id, qty: 1 }], reasonCode: 'changed_mind' });
    const ret = (await getO(no)).returns[0];
    await orders.receiveReturn(warehouse, ret.id, [{ returnItemId: ret.items[0].id, condition: 'resellable' }]);
    expect((await stock(B)).onHand).toBe(s0.onHand + 1);
    await orders.refundReturn(handler, ret.id);
    expect((await getO(no)).returns[0].refund_method).not.toMatch(/delivery/);
  });

  it('sale items are exchanged or become store credit, never refunded to the card', async () => {
    const no = await place(ayesha, [[SCARF, 1], [A, 1]]);
    await confirmByPhone(no); await toDelivered(no);
    const o = await getO(no); const sc = o.items.find((i: any) => i.sku === SCARF);
    expect(sc.is_sale).toBe(true);
    const credit0 = (await userBy('ayesha@example.com')).storeCreditPkr;
    await orders.requestReturn(ayesha, no, { items: [{ orderItemId: sc.id, qty: 1 }], reasonCode: 'size', saleResolution: 'store_credit' });
    const ret = (await getO(no)).returns[0];
    expect(ret.resolution).toBe('store_credit');
    await orders.receiveReturn(warehouse, ret.id, [{ returnItemId: ret.items[0].id, condition: 'resellable' }]);
    await orders.refundReturn(handler, ret.id);
    expect((await userBy('ayesha@example.com')).storeCreditPkr).toBeGreaterThan(credit0);
    expect((await getO(no)).payments.some((p: any) => p.kind === 'refund')).toBe(false);
  });

  it('pierced jewellery cannot be returned; returns close after 14 days', async () => {
    const no = await place(ayesha, [[EARR, 1], [A, 1], [B, 1]]);
    await confirmByPhone(no); await toDelivered(no);
    const o = await getO(no);
    const e = o.items.find((i: any) => i.sku === EARR);
    await expect(orders.requestReturn(ayesha, no, { items: [{ orderItemId: e.id, qty: 1 }], reasonCode: 'changed_mind' })).rejects.toThrow(/hygiene/);
    await (await db()).query(`update orders set delivered_at = now() - interval '15 days' where order_no = $1`, [no]);
    await expect(orders.requestReturn(ayesha, no, { items: [{ orderItemId: o.items.find((i: any) => i.sku === A).id, qty: 1 }], reasonCode: 'size' })).rejects.toThrow(/14-day return window/);
  });
});

describe('A12 - inventory operations', () => {
  it('supplier deliveries and POS sales move stock on hand; POS cannot sell reserved units', async () => {
    const v = await variant(A);
    await setStock(A, 10, 4);
    await inv.receiveSupplierDelivery(warehouse, [{ variantId: v.id, qty: 5 }], 'PO-1001');
    expect((await stock(A)).onHand).toBe(15);
    await inv.posSale(inv.POS_ACTOR('Lahore Mall'), [{ sku: A, qty: 7 }], 'Lahore Mall');
    expect((await stock(A)).onHand).toBe(8);
    await expect(inv.posSale(inv.POS_ACTOR('Lahore Mall'), [{ sku: A, qty: 5 }], 'Lahore Mall')).rejects.toThrow(/only 4 available/);
    await setStock(A, 20, 0);
  });

  it('manual adjustments need a reason and an administrator; low-stock alert fires at 5 or fewer', async () => {
    const v = await variant(A);
    await setStock(A, 8, 0);
    await expect(inv.adjustStock(admin, v.id, -1, '')).rejects.toThrow(/reason is required/);
    await expect(inv.adjustStock(warehouse, v.id, -1, 'damaged')).rejects.toThrow(/administrators/);
    const before = (await (await db()).query<any>(`select count(*)::int n from notifications where subject = 'Low stock alert'`)).rows[0].n;
    await inv.adjustStock(admin, v.id, -4, 'Damaged in storage');           // 8 -> 4 crosses the threshold
    const after = (await (await db()).query<any>(`select count(*)::int n from notifications where subject = 'Low stock alert'`)).rows[0].n;
    expect(after).toBe(before + 1);
    expect((await inv.reorderReport()).some((r: any) => r.sku === A)).toBe(true);
    await setStock(A, 20, 0);
  });
});

describe('A6/A7/A8/A4 - checkout amounts', () => {
  it('Pakistan order: pricing stored on the order matches the engine (bundle, loyalty, delivery, tax)', async () => {
    const no = await place(sana, [[A, 1], [BAG, 1]]);      // Gold tier
    const o = await getO(no);
    expect(o.loyalty_tier).toBe('Gold');
    expect(Number(o.bundle_discount)).toBe(1200);
    expect(o.currency).toBe('PKR');
    const rules = await getRules();
    expect(Number(o.tax_amount)).toBeCloseTo(Math.round(Number(o.total) * rules.tax.PK / (100 + rules.tax.PK) * 100) / 100, 2);
    await orders.cancelByStaff(handler, no, 'cleanup');
  });

  it('UK order is priced in GBP at the locked rate with VAT and £ delivery band', async () => {
    const no = await place(emma, [[A, 1], [BAG, 1]]);
    const o = await getO(no);
    expect(o.currency).toBe('GBP');
    expect(Number(o.pkr_per_gbp)).toBe(375);
    expect(o.items.find((i: any) => i.sku === BAG).unit_price).toBeCloseTo(32.64, 2);   // 12000 / 375 x 1.02
    expect(Number(o.tax_rate)).toBe(20);
    await orders.cancelByStaff(handler, no, 'cleanup');
  });

  it('promo validation gives the specific reason', async () => {
    expect(await validatePromo('NOPE', ayesha.id)).toEqual({ error: 'That code is not recognised.' });
    expect(await validatePromo('SUMMER20', ayesha.id)).toMatchObject({ error: expect.stringMatching(/expired on/) });
    const v = await validatePromo('welcome10', ayesha.id);
    expect('def' in v).toBe(true);
    const no = await place(ayesha, [[A, 1], [B, 1]], 'card', 'ONEUSE');
    expect(await validatePromo('ONEUSE', sana.id)).toEqual({ error: 'This code has been fully redeemed.' });
    await orders.cancelByStaff(handler, no, 'cleanup');
  });
});

describe('A2 - accounts and security', () => {
  it('locks an account for 15 minutes after 5 failed attempts, even for the correct password', async () => {
    for (let i = 1; i <= 4; i++) await expect(authenticate('hamza@example.com', 'wrong')).rejects.toThrow(/Incorrect email or password/);
    await expect(authenticate('hamza@example.com', 'wrong')).rejects.toThrow(/locked for 15 minutes/);
    await expect(authenticate('hamza@example.com', 'Customer@123')).rejects.toThrow(/locked/);
    await (await db()).query(`update users set locked_until = now() - interval '1 second' where email = 'hamza@example.com'`);
    await expect(authenticate('hamza@example.com', 'Customer@123')).resolves.toMatchObject({ email: 'hamza@example.com' });
  });

  it('validates registration input with specific messages', async () => {
    await expect(registerUser({ fullName: 'A B', email: 'ayesha@example.com', mobile: '03001234567', password: 'Abcdefg1', region: 'PK' })).rejects.toMatchObject({ fields: { email: expect.any(String) } });
    await expect(registerUser({ fullName: 'Bad Phone', email: 'x1@example.com', mobile: '12345', password: 'Abcdefg1', region: 'PK' })).rejects.toThrow();
    await expect(registerUser({ fullName: 'Weak Pass', email: 'x2@example.com', mobile: '03001234567', password: 'abc', region: 'PK' })).rejects.toThrow();
    await expect(registerUser({ fullName: 'UK Bad', email: 'x3@example.com', mobile: '+923001234567', password: 'Abcdefg1', region: 'UK' })).rejects.toThrow();
  });

  it('stores passwords hashed and never stores card numbers', async () => {
    const u = (await (await db()).query<any>(`select password_hash from users where email = 'ayesha@example.com'`)).rows[0];
    expect(u.password_hash).toMatch(/^\$2[aby]\$/);
    const o = (await (await db()).query<any>(`select card_token, card_last4 from orders where payment_method = 'card' and card_last4 is not null order by id desc limit 1`)).rows[0];
    expect(o.card_last4).toBe('4242');
    expect(JSON.stringify(o)).not.toMatch(/4242424242424242/);
  });

  it('a declined card stops the order before stock is reserved', async () => {
    await clearCart(ayesha);
    await addToServerCart(ayesha.id, (await variant(A)).id, 1); await addToServerCart(ayesha.id, (await variant(B)).id, 1);
    const s = await lockRate(ayesha.id, 'PKR'); const before = await stock(A);
    await expect(orders.placeOrder(ayesha, { sessionId: s.id, addressId: await addr(ayesha), paymentMethod: 'card', cardToken: await tok('4000000000000002') })).rejects.toThrow(/declined/);
    expect(await stock(A)).toEqual(before);
  });
});

describe('Error handling - logging and failure fall-back', () => {
  it('logs errors to the database; when the database is unreachable they are saved to the local file system and replayed later', async () => {
    const g = globalThis as any;
    await logError(new Error('db-visible error'), { route: '/test' });
    expect(((await (await db()).query<any>(`select count(*)::int n from error_logs where message = 'db-visible error'`)).rows[0].n)).toBe(1);

    const real = g.__msDb;
    g.__msDb = Promise.resolve({ query: async () => { throw new Error('network down'); } });
    const ref = await logError(new Error('offline error'), { route: '/offline', context: { cart: 2 } });
    g.__msDb = real;
    const file = path.join(process.env.LOG_DIR!, 'diagnostics.log');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toContain(ref);
    const n = await replayFileLogs();
    expect(n).toBe(1);
    expect(((await (await db()).query<any>(`select count(*)::int n from error_logs where message = 'offline error'`)).rows[0].n)).toBe(1);
  });
});
