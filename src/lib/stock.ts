/** Stock movements (A12): available = on hand - reserved. Every change is written to stock_movements. */
import type { Queryable } from './db';
import { notifyStaff } from './notify';

export type StockEvent =
  | 'initial_stock' | 'order_placed' | 'order_confirmed' | 'cancel_before_confirmation' | 'cancel_after_confirmation'
  | 'order_amended' | 'returned_to_sender' | 'return_received' | 'pos_sale' | 'supplier_delivery' | 'manual_adjustment';

export interface Actor { id: number | null; label: string }
export const SYSTEM: Actor = { id: null, label: 'System' };

export async function moveStock(q: Queryable, threshold: number, p: {
  variantId: number; dOnHand: number; dReserved: number; event: StockEvent; reason?: string; orderNo?: string; actor: Actor;
}) {
  const before = (await q.query<{ stock_on_hand: number; stock_reserved: number; sku: string }>(
    `select stock_on_hand, stock_reserved, sku from variants where id = $1`, [p.variantId])).rows[0];
  if (!before) throw new Error(`Variant ${p.variantId} not found`);
  const r = await q.query<{ stock_on_hand: number; stock_reserved: number }>(
    `update variants set stock_on_hand = stock_on_hand + $2, stock_reserved = stock_reserved + $3
     where id = $1 returning stock_on_hand, stock_reserved`, [p.variantId, p.dOnHand, p.dReserved]);
  const a = r.rows[0];
  await q.query(
    `insert into stock_movements(variant_id,event,delta_on_hand,delta_reserved,on_hand_after,reserved_after,reason,order_no,actor_user_id,actor_label)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [p.variantId, p.event, p.dOnHand, p.dReserved, a.stock_on_hand, a.stock_reserved, p.reason ?? null, p.orderNo ?? null, p.actor.id, p.actor.label]);
  const availBefore = Math.max(0, before.stock_on_hand - before.stock_reserved);
  const availAfter = Math.max(0, a.stock_on_hand - a.stock_reserved);
  if (availAfter <= threshold && availBefore > threshold) {
    await notifyStaff(q, { subject: 'Low stock alert', body: `${before.sku} is down to ${availAfter} available (threshold ${threshold}). Add it to the reorder report.`, orderNo: p.orderNo });
  }
  return { onHand: a.stock_on_hand, reserved: a.stock_reserved, available: availAfter };
}
