/** Cart (A3): variant required, live stock checks, quantity clamping, price-change notices, 30-day saved carts. */
import { db, type Queryable } from './db';
import { getRules, loyaltyFor, type Rules } from './rules';
import { getRate } from './fx';
import { priceCart, type PricedCart, type CategorySlug, type Country, type PromoDef } from './pricing';
import { validatePromo } from './promo';
import { fmt, pkrToGbp, r2, type Currency } from './money';
import { HttpError } from './errors';
import { photoFor } from './photos';

export interface CartInputItem { variantId: number; qty: number; priceSeenPkr?: number | null }
export interface CartLineView {
  variantId: number; productId: number; slug: string; name: string; sku: string; colour: string; colourHex: string;
  size: string | null; material: string | null; category: CategorySlug; subSlug: string; imageUrl: string | null;
  qty: number; requestedQty: number; available: number; maxQty: number;
  unit: number; listUnit: number; isSale: boolean; lineTotal: number; pricePkr: number; salePkr: number | null; notes: string[];
}
export interface CartView {
  lines: CartLineView[]; removed: { name: string; reason: string }[]; pricing: PricedCart; notices: string[];
  promo: { code: string; error: string | null } | null; count: number; fxError: string | null; fxStale: boolean; adjusted: boolean;
  rate: number | null;
}

/** 12-month spend (PKR) on completed, non-returned orders (A6). GBP orders count at the rate locked on the order. */
export async function spend12m(q: Queryable, userId: number, margin: number): Promise<number> {
  const r = await q.query<{ s: number }>(
    `select coalesce(sum(case when currency = 'GBP' then goods_total / $2::numeric * pkr_per_gbp else goods_total end), 0)::float s
     from orders where user_id = $1 and status = 'delivered' and placed_at > now() - interval '12 months'`, [userId, margin]);
  return Number(r.rows[0]?.s ?? 0);
}

export async function buildCart(items: CartInputItem[], opts: {
  country: Country; userId: number | null; promoCode?: string | null; cod?: boolean; rate?: number | null; rules?: Rules;
}): Promise<CartView> {
  const d = await db();
  const rules = opts.rules ?? (await getRules());
  const currency: Currency = opts.country === 'UK' ? 'GBP' : 'PKR';

  let rate = opts.rate ?? null; let fxError: string | null = null; let fxStale = false;
  let country = opts.country;
  if (currency === 'GBP' && !rate) {
    const r = await getRate();
    if (r.usable && r.rate) { rate = r.rate; fxStale = r.stale; } else { fxError = r.message ?? 'Exchange rate unavailable'; country = 'PK'; }
  }

  // merge duplicates
  const merged = new Map<number, CartInputItem>();
  for (const it of items) {
    const prev = merged.get(it.variantId);
    merged.set(it.variantId, { variantId: it.variantId, qty: (prev?.qty ?? 0) + it.qty, priceSeenPkr: it.priceSeenPkr ?? prev?.priceSeenPkr });
  }
  const ids = [...merged.keys()];
  const rows = ids.length ? (await d.query<any>(
    `select v.id vid, v.sku, v.size, v.colour, v.colour_hex, v.material vmat, v.stock_on_hand, v.stock_reserved, v.status vstatus,
            p.id pid, p.code pcode, p.slug, p.name, p.price_pkr, p.sale_price_pkr, p.status pstatus, p.image_url, c.slug cat, s.slug sub
     from variants v join products p on p.id = v.product_id join categories c on c.id = p.category_id join subcategories s on s.id = p.subcategory_id
     where v.id = any($1::int[])`, [ids])).rows : [];
  const byId = new Map(rows.map((r) => [r.vid as number, r]));

  const money = (pkr: number) => fmt(currency === 'GBP' && rate ? pkrToGbp(pkr, rate, rules.fxMarginMultiplier) : r2(pkr), currency === 'GBP' && rate ? 'GBP' : 'PKR');
  const lines: CartLineView[] = []; const removed: { name: string; reason: string }[] = []; const notices: string[] = [];
  let adjusted = false;

  for (const it of merged.values()) {
    const r = byId.get(it.variantId);
    if (!r || r.vstatus !== 'active' || r.pstatus !== 'active') { removed.push({ name: r?.name ?? 'An item', reason: 'is no longer available and was removed from your bag.' }); adjusted = true; continue; }
    const available = Math.max(0, r.stock_on_hand - r.stock_reserved);
    const label = `${r.name}${r.size ? ` (${r.size}` : ' ('}${r.size ? ', ' : ''}${r.colour})`;
    const notes: string[] = [];
    let qty = Math.max(1, Math.floor(it.qty));
    if (available === 0) { removed.push({ name: label, reason: 'is now out of stock and was removed from your bag.' }); adjusted = true; continue; }
    if (qty > available) { notes.push(`Only ${available} available - quantity reduced from ${qty} to ${available}.`); qty = available; adjusted = true; }
    if (qty > rules.limits.maxQtyPerVariant) { notes.push(`Maximum ${rules.limits.maxQtyPerVariant} of one item per order - quantity reduced.`); qty = rules.limits.maxQtyPerVariant; adjusted = true; }
    const eff = r.sale_price_pkr ?? r.price_pkr;
    if (it.priceSeenPkr != null && Math.abs(Number(it.priceSeenPkr) - eff) > 0.004) {
      notes.push(`The price changed from ${money(it.priceSeenPkr)} to ${money(eff)}.`); adjusted = true;
    }
    lines.push({
      variantId: r.vid, productId: r.pid, slug: r.slug, name: r.name, sku: r.sku, colour: r.colour, colourHex: r.colour_hex,
      size: r.size, material: r.vmat, category: r.cat, subSlug: r.sub, imageUrl: photoFor(r.pcode, r.sub, r.image_url),
      qty, requestedQty: it.qty, available, maxQty: Math.min(available, rules.limits.maxQtyPerVariant),
      unit: 0, listUnit: 0, isSale: r.sale_price_pkr != null, lineTotal: 0, pricePkr: r.price_pkr, salePkr: r.sale_price_pkr, notes,
    });
  }
  for (const x of removed) notices.push(`${x.name} ${x.reason}`);
  for (const l of lines) for (const n of l.notes) notices.push(`${l.name}: ${n}`);

  // loyalty + promo
  let tier = { tier: 'Bronze', pct: 0 };
  if (opts.userId) {
    const spend = await spend12m(d, opts.userId, rules.fxMarginMultiplier);
    const t = loyaltyFor(rules, spend); tier = { tier: t.tier, pct: t.pct };
  }
  let promoDef: PromoDef | null = null; let promoInfo: CartView['promo'] = null;
  if (opts.promoCode) {
    const v = await validatePromo(opts.promoCode, opts.userId);
    if ('def' in v) promoDef = v.def; else promoInfo = { code: opts.promoCode.toUpperCase(), error: v.error };
  }
  const pricing = priceCart(
    lines.map((l) => ({ key: l.variantId, qty: l.qty, pricePkr: l.pricePkr, salePkr: l.salePkr, category: l.category })),
    { country, rate, rules, loyaltyPct: tier.pct, loyaltyTier: tier.tier, promo: promoDef, cod: opts.cod },
  );
  if (promoDef) promoInfo = { code: promoDef.code, error: pricing.promoError };
  pricing.lines.forEach((pl, i) => { lines[i].unit = pl.unit; lines[i].listUnit = pl.listUnit; lines[i].lineTotal = pl.lineTotal; });
  return { lines, removed, pricing, notices, promo: promoInfo, count: lines.reduce((a, l) => a + l.qty, 0), fxError, fxStale, adjusted, rate };
}

/* ------------------------------ server-side cart (logged-in customers, 30 days) ------------------------------ */
export async function getServerCart(userId: number): Promise<CartInputItem[]> {
  const d = await db();
  const rules = await getRules();
  // One statement: expired rows (A3: logged-in carts are kept 30 days) are deleted and the live rows returned in a single round trip.
  const r = await d.query<any>(
    `with expired as (delete from cart_items where user_id = $1 and updated_at < now() - ($2 || ' days')::interval)
     select variant_id, qty, price_seen_pkr from cart_items where user_id = $1 and updated_at >= now() - ($2 || ' days')::interval order by updated_at`,
    [userId, String(rules.cartDays)]);
  return r.rows.map((x) => ({ variantId: x.variant_id, qty: x.qty, priceSeenPkr: x.price_seen_pkr }));
}

async function currentPrice(q: Queryable, variantId: number) {
  const r = (await q.query<any>(
    `select coalesce(p.sale_price_pkr, p.price_pkr) eff, v.stock_on_hand - v.stock_reserved avail, v.status vs, p.status ps
     from variants v join products p on p.id = v.product_id where v.id = $1`, [variantId])).rows[0];
  return r as { eff: number; avail: number; vs: string; ps: string } | undefined;
}

export async function addToServerCart(userId: number, variantId: number, qty: number) {
  const d = await db(); const rules = await getRules();
  const cur = await currentPrice(d, variantId);
  if (!cur || cur.vs !== 'active' || cur.ps !== 'active') throw new HttpError(404, 'That item is no longer available');
  const existing = (await d.query<any>(`select qty from cart_items where user_id = $1 and variant_id = $2`, [userId, variantId])).rows[0]?.qty ?? 0;
  const want = existing + qty;
  const avail = Math.max(0, cur.avail);
  if (avail === 0) throw new HttpError(409, 'Sorry, that size and colour is out of stock.');
  if (want > avail) throw new HttpError(409, `Only ${avail} available${existing ? ` (you already have ${existing} in your bag)` : ''}.`);
  if (want > rules.limits.maxQtyPerVariant) throw new HttpError(409, `You can buy up to ${rules.limits.maxQtyPerVariant} of one item per order.`);
  await d.query(
    `insert into cart_items(user_id, variant_id, qty, price_seen_pkr) values ($1,$2,$3,$4)
     on conflict (user_id, variant_id) do update set qty = $3, price_seen_pkr = $4, updated_at = now()`, [userId, variantId, want, cur.eff]);
}
export async function setServerCartQty(userId: number, variantId: number, qty: number) {
  const d = await db(); const rules = await getRules();
  if (qty <= 0) { await d.query(`delete from cart_items where user_id = $1 and variant_id = $2`, [userId, variantId]); return; }
  const cur = await currentPrice(d, variantId);
  if (!cur) throw new HttpError(404, 'That item is no longer available');
  const avail = Math.max(0, cur.avail);
  if (qty > avail) throw new HttpError(409, `Only ${avail} available.`);
  if (qty > rules.limits.maxQtyPerVariant) throw new HttpError(409, `You can buy up to ${rules.limits.maxQtyPerVariant} of one item per order.`);
  await d.query(`update cart_items set qty = $3, price_seen_pkr = $4, updated_at = now() where user_id = $1 and variant_id = $2`, [userId, variantId, qty, cur.eff]);
}
/** Persist adjustments that buildCart() made (clamped quantities, removed items, acknowledged price changes). */
export async function syncServerCart(userId: number, view: CartView, originalIds: number[]) {
  if (!view.adjusted) return;
  const d = await db();
  const keep = new Set(view.lines.map((l) => l.variantId));
  for (const id of originalIds) if (!keep.has(id)) await d.query(`delete from cart_items where user_id = $1 and variant_id = $2`, [userId, id]);
  for (const l of view.lines) await d.query(`update cart_items set qty = $3, price_seen_pkr = $4 where user_id = $1 and variant_id = $2`, [userId, l.variantId, l.qty, l.salePkr ?? l.pricePkr]);
}
/** Guest cart is merged into the account cart on login/registration (A2). */
export async function mergeGuestCart(userId: number, guest: { variantId: number; qty: number }[]) {
  const d = await db(); const rules = await getRules();
  for (const g of guest.slice(0, 50)) {
    if (!Number.isInteger(g.variantId) || !Number.isInteger(g.qty) || g.qty < 1) continue;
    const cur = await currentPrice(d, g.variantId);
    if (!cur || cur.vs !== 'active' || cur.ps !== 'active' || cur.avail <= 0) continue;
    const existing = (await d.query<any>(`select qty from cart_items where user_id = $1 and variant_id = $2`, [userId, g.variantId])).rows[0]?.qty ?? 0;
    const qty = Math.min(existing + g.qty, cur.avail, rules.limits.maxQtyPerVariant);
    await d.query(
      `insert into cart_items(user_id, variant_id, qty, price_seen_pkr) values ($1,$2,$3,$4)
       on conflict (user_id, variant_id) do update set qty = $3, price_seen_pkr = $4, updated_at = now()`, [userId, g.variantId, qty, cur.eff]);
  }
}
