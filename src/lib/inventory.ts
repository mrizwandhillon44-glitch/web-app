/** Inventory operations (A12): supplier deliveries, manual adjustments, POS sales, history and reorder report. */
import { db } from './db';
import { getRules } from './rules';
import { moveStock, SYSTEM, type Actor } from './stock';
import { HttpError } from './errors';
import type { SessionUser } from './auth';
import { staffActor } from './orders';

export async function listVariants(f: { q?: string; low?: boolean; limit?: number } = {}) {
  const d = await db(); const rules = await getRules();
  const params: unknown[] = []; const where: string[] = [];
  if (f.q) { params.push(`%${f.q}%`); where.push(`(v.sku ilike $${params.length} or p.name ilike $${params.length} or v.colour ilike $${params.length})`); }
  if (f.low) { params.push(rules.lowStockThreshold); where.push(`(v.stock_on_hand - v.stock_reserved) <= $${params.length}`); }
  return (await d.query<any>(
    `select v.id, v.sku, v.size, v.colour, v.material, v.stock_on_hand, v.stock_reserved, greatest(v.stock_on_hand - v.stock_reserved, 0) as available,
            v.status, p.name, p.slug, p.code, c.name category, s.name subcategory
     from variants v join products p on p.id = v.product_id join categories c on c.id = p.category_id join subcategories s on s.id = p.subcategory_id
     ${where.length ? 'where ' + where.join(' and ') : ''} order by p.name, v.colour, v.size limit ${f.limit ?? 300}`, params)).rows;
}

export async function stockHistory(f: { variantId?: number; limit?: number } = {}) {
  const d = await db();
  return (await d.query<any>(
    `select m.*, v.sku, p.name from stock_movements m join variants v on v.id = m.variant_id join products p on p.id = v.product_id
     ${f.variantId ? 'where m.variant_id = $1' : ''} order by m.created_at desc, m.id desc limit ${f.limit ?? 100}`, f.variantId ? [f.variantId] : [])).rows;
}

export async function reorderReport() {
  const d = await db(); const rules = await getRules();
  return (await d.query<any>(
    `select v.id, v.sku, p.name, v.size, v.colour, c.name category, greatest(v.stock_on_hand - v.stock_reserved, 0) available, v.stock_on_hand, v.stock_reserved,
            greatest(15 - (v.stock_on_hand - v.stock_reserved), 0) suggested
     from variants v join products p on p.id = v.product_id join categories c on c.id = p.category_id
     where v.status = 'active' and p.status = 'active' and (v.stock_on_hand - v.stock_reserved) <= $1 order by available asc, p.name`, [rules.lowStockThreshold])).rows;
}

export async function adjustStock(staff: SessionUser, variantId: number, delta: number, reason: string) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can make manual stock adjustments.');
  if (!Number.isInteger(delta) || delta === 0) throw new HttpError(422, 'Enter a quantity (positive or negative)', { delta: 'Enter a whole number other than 0' });
  if (!reason.trim()) throw new HttpError(422, 'A reason is required for manual adjustments (damage, loss, stock count)', { reason: 'Required' });
  const d = await db(); const rules = await getRules();
  return d.tx(async (q) => {
    const v = (await q.query<any>(`select stock_on_hand from variants where id = $1 for update`, [variantId])).rows[0];
    if (!v) throw new HttpError(404, 'Variant not found');
    if (v.stock_on_hand + delta < 0) throw new HttpError(422, `Stock on hand cannot go below zero (currently ${v.stock_on_hand}).`, { delta: 'Too low' });
    return moveStock(q, rules.lowStockThreshold, { variantId, dOnHand: delta, dReserved: 0, event: 'manual_adjustment', reason: reason.trim(), actor: staffActor(staff) });
  });
}

export async function receiveSupplierDelivery(staff: SessionUser, lines: { variantId: number; qty: number }[], reference: string) {
  if (!['warehouse', 'admin'].includes(staff.role)) throw new HttpError(403, 'Only warehouse staff can receive supplier deliveries.');
  const clean = lines.filter((l) => Number.isInteger(l.qty) && l.qty > 0);
  if (!clean.length) throw new HttpError(422, 'Enter at least one quantity received.');
  const d = await db(); const rules = await getRules();
  await d.tx(async (q) => {
    for (const l of clean) await moveStock(q, rules.lowStockThreshold, { variantId: l.variantId, dOnHand: l.qty, dReserved: 0, event: 'supplier_delivery', reason: reference.trim() || 'Supplier delivery', actor: staffActor(staff) });
  });
}

/** Called by the store POS (API key) or the admin "record in-store sale" form. Reduces stock on hand (A12). */
export async function posSale(actor: Actor, lines: { variantId?: number; sku?: string; qty: number }[], store: string) {
  const d = await db(); const rules = await getRules();
  return d.tx(async (q) => {
    const out: { sku: string; available: number }[] = [];
    for (const l of lines) {
      if (!Number.isInteger(l.qty) || l.qty < 1) throw new HttpError(422, 'Quantity must be at least 1');
      const v = (await q.query<any>(`select id, sku, stock_on_hand, stock_reserved from variants where ${l.variantId ? 'id = $1' : 'sku = $1'} for update`, [l.variantId ?? l.sku])).rows[0];
      if (!v) throw new HttpError(404, `Unknown item ${l.sku ?? l.variantId}`);
      if (v.stock_on_hand - v.stock_reserved < l.qty) throw new HttpError(409, `${v.sku}: only ${Math.max(0, v.stock_on_hand - v.stock_reserved)} available (the rest is reserved for online orders).`);
      const r = await moveStock(q, rules.lowStockThreshold, { variantId: v.id, dOnHand: -l.qty, dReserved: 0, event: 'pos_sale', reason: `In-store sale (${store})`, actor });
      out.push({ sku: v.sku, available: r.available });
    }
    return out;
  });
}
export const POS_ACTOR = (store: string): Actor => ({ id: null, label: `POS till (${store})` });
export { SYSTEM };
