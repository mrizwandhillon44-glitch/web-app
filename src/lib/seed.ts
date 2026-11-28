/**
 * Creates the schema (if missing) and loads demo data (first run only).
 * IMPORTANT: this module must only use the handle it is given - never db() - because db() waits for this to finish.
 */
import bcrypt from 'bcryptjs';
import { schemaSql, type Db, type Queryable } from './db';
import { CATEGORIES, COLOURS, PRODUCTS, PROMOS, SHOE_SIZES, BELT_SIZES, type SeedProduct } from './catalogData';
import { DEFAULT_RULES } from './rules';
import { priceCart, type PromoDef, type Country } from './pricing';
import { insertOrderRows, type OrderLineInsert } from './orders';
import { slugify } from './util';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Indexes that keep catalogue, stock and order queries fast as the data grows (all idempotent). */
const PERF_INDEXES = `
  create index if not exists order_items_product_idx on order_items (product_id);
  create index if not exists variants_product_status_idx on variants (product_id, status);
  create index if not exists cart_items_user_idx on cart_items (user_id, updated_at);
  create index if not exists wishlist_user_idx on wishlist (user_id);
  create index if not exists products_status_idx on products (status, created_at desc);
`;

export async function ensureSchemaAndSeed(d: Db) {
  const exists = (await d.query<{ t: string | null }>(`select to_regclass('public.users')::text as t`)).rows[0]?.t;
  if (!exists) await d.exec(schemaSql());
  const flags = new Set((await d.query<{ key: string }>(`select key from settings where key in ('seeded', 'perf_indexes_v1')`)).rows.map((r) => r.key));
  if (!flags.has('perf_indexes_v1')) { // databases created before 1.8.0 get the extra indexes once (new ones get them from schema.sql)
    await d.exec(PERF_INDEXES);
    await d.query(`insert into settings(key, value) values ('perf_indexes_v1', 'true'::jsonb) on conflict (key) do nothing`);
  }
  if (flags.has('seeded')) return;
  await d.tx(async (q) => {
    if (d.mode === 'postgres') await q.query('select pg_advisory_xact_lock(4242)');
    if ((await q.query(`select 1 from settings where key = 'seeded'`)).rowCount) return;
    await seedAll(q);
    await q.query(`insert into settings(key, value) values ('seeded', 'true'::jsonb)`);
  });
}

interface V { id: number; productId: number; sku: string; name: string; cat: string; sub: string; colour: string; size: string | null; pricePkr: number; salePkr: number | null; returnable: boolean; onHand: number }

async function seedAll(q: Queryable) {
  const rand = rng(20261128);
  await q.query(`insert into settings(key, value) values ('rules', $1::jsonb)`, [JSON.stringify(DEFAULT_RULES)]);
  await q.query(`insert into exchange_rates(pkr_per_gbp, source) values (375, 'seed')`);

  /* ------------------------------------------------ catalogue */
  const catId = new Map<string, number>(); const subId = new Map<string, number>();
  let order = 0;
  for (const c of CATEGORIES) {
    const id = (await q.query<any>(`insert into categories(slug,name,description,sort_order) values ($1,$2,$3,$4) returning id`, [c.slug, c.name, c.description, order++])).rows[0].id;
    catId.set(c.slug, id);
    let so = 0;
    for (const [slug, name] of c.subs) {
      subId.set(`${c.slug}/${slug}`, (await q.query<any>(`insert into subcategories(category_id,slug,name,sort_order) values ($1,$2,$3,$4) returning id`, [id, slug, name, so++])).rows[0].id);
    }
  }
  const vlist: V[] = [];
  for (const p of PRODUCTS) {
    const created = new Date(Date.now() - (p.newDays != null ? p.newDays : 20 + (hash(p.code) % 100)) * 864e5);
    const pid = (await q.query<any>(
      `insert into products(code,slug,name,category_id,subcategory_id,description,price_pkr,sale_price_pkr,material,is_returnable,created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [p.code, slugify(p.name), p.name, catId.get(p.cat), subId.get(`${p.cat}/${p.sub}`), p.desc, p.price, p.sale ?? null, p.materials?.[0] ?? null, p.returnable ?? true, created.toISOString()])).rows[0].id;
    const combos = variantCombos(p);
    for (const cb of combos) {
      const col = COLOURS[cb.colour];
      const h = hash(p.code + cb.colour + (cb.size ?? '') + (cb.material ?? ''));
      let stock = p.stockBias === 'out' ? 0 : p.stockBias === 'low' ? h % 5 : p.stockBias === 'high' ? 10 + (h % 15) : h % 13 === 0 ? 0 : h % 9 === 0 ? 1 + (h % 4) : 6 + (h % 14);
      const sku = `${p.code}-${cb.colour.slice(0, 3).toUpperCase()}${cb.size ? '-' + cb.size.replace(/\s/g, '') : ''}${cb.material ? '-' + cb.material.replace(/\s/g, '').slice(0, 3).toUpperCase() : ''}`;
      const vid = (await q.query<any>(
        `insert into variants(product_id,sku,size,colour,colour_hex,colour_family,material,stock_on_hand) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [pid, sku, cb.size, cb.colour, col.hex, col.family, cb.material, stock])).rows[0].id;
      await q.query(`insert into stock_movements(variant_id,event,delta_on_hand,delta_reserved,on_hand_after,reserved_after,reason,actor_label) values ($1,'initial_stock',$2,0,$2,0,'Opening stock','System (seed)')`, [vid, stock]);
      vlist.push({ id: vid, productId: pid, sku, name: p.name, cat: p.cat, sub: p.sub, colour: cb.colour, size: cb.size, pricePkr: p.price, salePkr: p.sale ?? null, returnable: p.returnable ?? true, onHand: stock });
    }
  }

  /* ------------------------------------------------ promos */
  for (const pr of PROMOS) {
    await q.query(`insert into promo_codes(code,kind,value,starts_at,ends_at,min_spend_pkr,usage_limit,per_customer_limit) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [pr.code, pr.kind, pr.value, new Date(Date.now() + pr.startsDays * 864e5).toISOString(), new Date(Date.now() + pr.endsDays * 864e5).toISOString(), pr.min, pr.limit, pr.per]);
  }

  /* ------------------------------------------------ users */
  const mk = async (email: string, name: string, mobile: string, pw: string, region: 'PK' | 'UK', role: string) =>
    (await q.query<any>(`insert into users(email,full_name,mobile,password_hash,region,role,email_verified) values ($1,$2,$3,$4,$5,$6,true) returning id`,
      [email, name, mobile, await bcrypt.hash(pw, 10), region, role])).rows[0].id as number;
  const admin = await mk('admin@maisonsole.pk', 'Areeba Khan', '+923001110001', 'Admin@12345', 'PK', 'admin');
  const handler = await mk('handler@maisonsole.pk', 'Bilal Ahmed', '+923001110002', 'Handler@123', 'PK', 'order_handler');
  const warehouse = await mk('warehouse@maisonsole.pk', 'Hina Malik', '+923001110003', 'Warehouse@123', 'PK', 'warehouse');
  const cust = {
    ayesha: await mk('ayesha@example.com', 'Ayesha Siddiqui', '+923211234567', 'Customer@123', 'PK', 'customer'),
    sana: await mk('sana@example.com', 'Sana Rehman', '+923331234567', 'Customer@123', 'PK', 'customer'),
    hamza: await mk('hamza@example.com', 'Hamza Tariq', '+923451234567', 'Customer@123', 'PK', 'customer'),
    emma: await mk('emma@example.co.uk', 'Emma Clarke', '+447700900123', 'Customer@123', 'UK', 'customer'),
  };
  const addrs: Record<string, any> = {
    ayesha: { name: 'Ayesha Siddiqui', phone: '+923211234567', line1: 'House 12, Street 4, Gulberg III', city: 'Lahore', province: 'Punjab', postcode: null, country: 'PK' },
    sana: { name: 'Sana Rehman', phone: '+923331234567', line1: 'Flat 7, Block B, F-10 Markaz', city: 'Islamabad', province: 'Islamabad Capital Territory', postcode: null, country: 'PK' },
    hamza: { name: 'Hamza Tariq', phone: '+923451234567', line1: '221 Khayaban-e-Ittehad, DHA Phase 6', city: 'Karachi', province: 'Sindh', postcode: null, country: 'PK' },
    emma: { name: 'Emma Clarke', phone: '+447700900123', line1: '14 Oak Lane', city: 'Manchester', province: null, postcode: 'M1 4BT', country: 'UK' },
  };
  const addrRow: Record<string, any> = {};
  for (const [k, a] of Object.entries(addrs)) {
    await q.query(`insert into addresses(user_id,label,recipient_name,phone,line1,city,province,postcode,country,is_default) values ($1,'Home',$2,$3,$4,$5,$6,$7,$8,true)`,
      [(cust as any)[k], a.name, a.phone, a.line1, a.city, a.province, a.postcode, a.country]);
    addrRow[k] = { recipientName: a.name, phone: a.phone, line1: a.line1, line2: '', city: a.city, province: a.province ?? '', postcode: a.postcode ?? '', country: a.country };
  }

  /* ------------------------------------------------ historical orders (for dashboards, loyalty and reports) */
  const planned: { who: keyof typeof cust; n: number; maxPrice: number; pct: number; tier: string; topUp?: number }[] = [
    { who: 'ayesha', n: 11, maxPrice: 9500, pct: 5, tier: 'Silver', topUp: 58000 },
    { who: 'sana', n: 15, maxPrice: 19000, pct: 10, tier: 'Gold', topUp: 165000 },
    { who: 'hamza', n: 13, maxPrice: 5200, pct: 0, tier: 'Bronze' },
    { who: 'emma', n: 8, maxPrice: 9500, pct: 0, tier: 'Bronze' },
  ];
  const stockUsed = new Map<number, number>();
  const spend: Record<string, number> = {};

  async function makeOrder(who: keyof typeof cust, cfg: typeof planned[number], ageH: number, forced?: string) {
    const country: Country = who === 'emma' ? 'UK' : 'PK';
    const n = 1 + Math.floor(rand() * 3);
    const pool = vlist.filter((v) => v.pricePkr <= cfg.maxPrice && v.onHand - (stockUsed.get(v.id) ?? 0) > 6);
    const chosen: V[] = [];
    for (let i = 0; i < n; i++) { const v = pool[Math.floor(rand() * pool.length)]; if (v && !chosen.find((c) => c.id === v.id)) chosen.push(v); }
    if (!chosen.length) return;
    // bundle demo: sometimes add a bag
    const qtys = chosen.map(() => (rand() < 0.15 ? 2 : 1));
    const lines: OrderLineInsert[] = chosen.map((v, i) => ({ variantId: v.id, productId: v.productId, sku: v.sku, name: v.name, category: v.cat, sub: v.sub, colour: v.colour, size: v.size, qty: qtys[i], pricePkr: v.pricePkr, salePkr: v.salePkr, returnable: v.returnable }));
    const rate = country === 'UK' ? 375 : null;
    let method: 'card' | 'cod' | 'bank_transfer' = country === 'UK' || rand() < 0.55 ? 'card' : rand() < 0.65 ? 'cod' : 'bank_transfer';
    const pricing0 = priceCart(lines.map((l, i) => ({ key: i, qty: l.qty, pricePkr: l.pricePkr, salePkr: l.salePkr, category: l.category as any })),
      { country, rate, rules: DEFAULT_RULES, loyaltyPct: cfg.pct, loyaltyTier: cfg.tier, promo: null as PromoDef | null, cod: method === 'cod' });
    if (!pricing0.limits.ok) return;
    if (method === 'cod' && pricing0.total - pricing0.codFee > DEFAULT_RULES.cod.maxOrderPkr) method = 'card';
    const pricing = method === 'cod' ? pricing0 : priceCart(lines.map((l, i) => ({ key: i, qty: l.qty, pricePkr: l.pricePkr, salePkr: l.salePkr, category: l.category as any })),
      { country, rate, rules: DEFAULT_RULES, loyaltyPct: cfg.pct, loyaltyTier: cfg.tier, promo: null, cod: false });

    // pick the end state
    let end: string;
    if (forced) end = forced;
    else if (ageH < 24) end = 'awaiting_confirmation';
    else if (ageH < 60) end = ['confirmed', 'picking_packing', 'dispatched', 'out_for_delivery', 'cancelled'][Math.floor(rand() * 5)];
    else { const r = rand(); end = r < 0.74 ? 'delivered' : r < 0.88 ? 'cancelled' : 'delivered'; }
    if (end === 'delivered' && ageH < 24 * 12 && rand() < 0.22) end = ageH < 24 * 6 ? 'return_requested' : 'refunded';

    const placed = new Date(Date.now() - ageH * 3.6e6);
    const t = (h: number) => new Date(placed.getTime() + h * 3.6e6);
    const confirmHours = method === 'bank_transfer' ? 48 : 24;
    const no = (await q.query<any>(
      `insert into order_counters(day,n) values ($1::date,1) on conflict (day) do update set n = order_counters.n + 1 returning n, to_char(day,'YYYYMMDD') d`,
      [new Date(placed.getTime() + 5 * 3.6e6).toISOString().slice(0, 10)])).rows[0];
    const orderNo = `MS-${no.d}-${String(no.n).padStart(4, '0')}`;
    const user = (await q.query<any>(`select email, mobile, full_name from users where id = $1`, [(cust as any)[who]])).rows[0];
    const id = await insertOrderRows(q, {
      orderNo, userId: (cust as any)[who], status: 'awaiting_confirmation', pricing, lines, rate,
      payment: { method, status: method === 'card' ? 'paid' : method === 'cod' ? 'cod_pending' : 'pending', last4: method === 'card' ? '4242' : null, brand: method === 'card' ? 'Visa' : null, token: method === 'card' ? 'tok_test_seed' : null },
      contact: { name: user.full_name, email: user.email, phone: user.mobile }, address: addrRow[who], placedAt: placed,
      confirmDeadline: t(confirmHours), paymentDueAt: method === 'bank_transfer' ? t(48) : null,
    });
    const hist = async (from: string | null, to: string, at: Date, actor: string, note: string | null = null) =>
      q.query(`insert into order_status_history(order_id,from_status,to_status,actor_label,note,created_at) values ($1,$2,$3,$4,$5,$6)`, [id, from, to, actor, note, at.toISOString()]);
    await hist(null, 'awaiting_confirmation', placed, 'System', 'Order placed. Stock reserved.');

    const budget = Math.max(2, ageH * 0.85);
    const step = (min: number, max: number) => min + rand() * (max - min);
    let cursor = 0; let status = 'awaiting_confirmation'; let at = placed;
    const adv = async (to: string, min: number, max: number, actor: string, note: string | null = null, set: Record<string, unknown> = {}) => {
      cursor = Math.min(cursor + step(min, max), budget); at = t(cursor);
      await hist(status, to, at, actor, note); status = to;
      const cols = Object.keys(set);
      await q.query(`update orders set status = $2, updated_at = $3${cols.map((c, i) => `, ${c} = $${i + 4}`).join('')} where id = $1`, [id, to, at.toISOString(), ...cols.map((c) => set[c])]);
    };
    const confirm = async () => {
      if (rand() < 0.3) await q.query(`insert into contact_attempts(order_id,attempted_at,method,outcome,notes,staff_user_id) values ($1,$2,'phone','no_response','Phone not answered',$3)`, [id, t(Math.min(1, budget / 4)).toISOString(), handler]);
      const m = method === 'card' ? (['phone', 'sms', 'email'] as const)[Math.floor(rand() * 3)] : 'phone';
      cursor = Math.min(cursor + step(1, 7), budget);
      await q.query(`insert into contact_attempts(order_id,attempted_at,method,outcome,notes,staff_user_id) values ($1,$2,$3,'confirmed','Customer confirmed order',$4)`, [id, t(cursor).toISOString(), m, handler]);
      await adv('confirmed', 0.01, 0.02, 'Bilal Ahmed (order handler)', `Confirmed by ${m}`, { confirmed_at: t(cursor).toISOString() });
      if (method === 'bank_transfer') {
        await q.query(`update orders set payment_status = 'paid' where id = $1`, [id]);
        await q.query(`insert into payment_events(order_id,kind,amount,currency,reference,actor_label,created_at) values ($1,'bank_received',$2,'PKR','Bank transfer received','Bilal Ahmed (order handler)',$3)`, [id, pricing.total, t(cursor).toISOString()]);
      }
    };
    const rest = ['picking_packing', 'dispatched', 'out_for_delivery', 'delivered'];
    const wh = 'Hina Malik (warehouse)';

    if (end === 'awaiting_confirmation') {
      for (const l of lines) {
        stockUsed.set(l.variantId, (stockUsed.get(l.variantId) ?? 0) + l.qty);
        await q.query(`update variants set stock_reserved = stock_reserved + $2 where id = $1`, [l.variantId, l.qty]);
        const v = (await q.query<any>(`select stock_on_hand, stock_reserved from variants where id = $1`, [l.variantId])).rows[0];
        await q.query(`insert into stock_movements(variant_id,event,delta_on_hand,delta_reserved,on_hand_after,reserved_after,reason,order_no,actor_label,created_at) values ($1,'order_placed',0,$2,$3,$4,'Order placed',$5,'System',$6)`,
          [l.variantId, l.qty, v.stock_on_hand, v.stock_reserved, orderNo, placed.toISOString()]);
      }
      await q.query(`insert into notifications(audience,channel,subject,body,order_no,created_at) values ('staff','in_app',$1,$2,$3,$4)`,
        [`New order ${orderNo}`, `${user.full_name} placed ${orderNo}. Confirm within ${confirmHours}h.`, orderNo, placed.toISOString()]);
    } else if (end === 'cancelled') {
      const before = rand() < 0.6;
      if (!before) await confirm();
      await q.query(`insert into contact_attempts(order_id,attempted_at,method,outcome,notes,staff_user_id) values ($1,$2,'phone',$3,$4,$5)`,
        [id, t(Math.min(budget, 3)).toISOString(), before ? 'cancelled_by_customer' : 'no_response', before ? 'Customer changed their mind' : 'No answer', handler]);
      await adv('cancelled', 0.5, 6, before ? 'Bilal Ahmed (order handler)' : 'System', before ? 'Cancelled by customer during confirmation' : 'Not confirmed within the allowed time',
        { cancel_reason: before ? 'Cancelled by customer during confirmation' : 'Not confirmed within the allowed time', cancelled_by: before ? 'customer (via staff)' : 'system (automatic)' });
      if (method === 'card') await q.query(`update orders set payment_status = 'refunded' where id = $1`, [id]);
    } else {
      await confirm();
      const upto = end === 'confirmed' ? 0 : end === 'picking_packing' ? 1 : end === 'dispatched' ? 2 : end === 'out_for_delivery' ? 3 : 4;
      for (let i = 0; i < upto; i++) {
        const to = rest[i];
        const set: Record<string, unknown> = {};
        if (to === 'dispatched') { set.courier = ['TCS', 'Leopards', 'Royal Mail', 'M&P'][Math.floor(rand() * 3) + (country === 'UK' ? 0 : 0)]; set.tracking_no = 'TRK' + Math.floor(rand() * 9e8 + 1e8); set.invoice_printed = true; }
        if (to === 'picking_packing') set.invoice_printed = false;
        if (to === 'delivered') { set.delivered_at = null; }
        await adv(to, to === 'delivered' ? 6 : 1.5, to === 'delivered' ? 30 : 14, wh, null, set);
        if (to === 'delivered') {
          await q.query(`update orders set delivered_at = $2, payment_status = case when payment_method = 'cod' then 'cod_collected' else payment_status end where id = $1`, [id, at.toISOString()]);
        }
        if (to === 'dispatched') await q.query(`update order_items set picked = true where order_id = $1`, [id]);
      }
      if (['picking_packing'].includes(end)) await q.query(`update order_items set picked = false where order_id = $1`, [id]);
      if (end === 'return_requested' || end === 'refunded') {
        const it = (await q.query<any>(`select * from order_items where order_id = $1 and returnable order by id limit 1`, [id])).rows[0];
        if (it) {
          const rid = (await q.query<any>(`insert into returns(order_id,status,reason_code,resolution,requested_at) values ($1,'requested',$2,$3,$4) returning id`,
            [id, ['size', 'faulty', 'changed_mind'][Math.floor(rand() * 3)], it.is_sale ? 'store_credit' : 'refund', (cursor + 2 < budget ? t(cursor + 2) : t(budget)).toISOString()])).rows[0].id;
          await q.query(`insert into return_items(return_id,order_item_id,qty) values ($1,$2,1)`, [rid, it.id]);
          await adv('return_requested', 1, 4, 'Customer', 'Return requested');
          if (end === 'refunded') {
            await q.query(`update return_items set condition = 'resellable' where return_id = $1`, [rid]);
            await adv('return_received', 20, 40, wh, 'Return received and inspected');
            const amt = Math.round((Number(it.line_total) - Number(it.discount_alloc)) / it.qty * 100) / 100;
            await q.query(`update returns set status = 'refunded', received_at = $2, refunded_at = $2, refund_amount = $3, refund_method = $4 where id = $1`, [rid, at.toISOString(), amt, it.is_sale ? 'store credit' : 'original card']);
            await adv('refunded', 6, 20, 'Bilal Ahmed (order handler)', 'Return settled');
          }
        }
      }
      if (end === 'delivered') spend[who] = (spend[who] ?? 0) + (country === 'UK' ? pricing.goodsTotal / 1.02 * 375 : pricing.goodsTotal);
    }
  }

  // regular recent history
  for (const cfg of planned) {
    for (let i = 0; i < cfg.n; i++) {
      const ageH = 3 + rand() * 24 * 29;
      await makeOrder(cfg.who, cfg, ageH);
    }
  }
  // four orders waiting for confirmation right now (incl. one near its deadline)
  await makeOrder('ayesha', planned[0], 1.5, 'awaiting_confirmation');
  await makeOrder('hamza', planned[2], 7, 'awaiting_confirmation');
  await makeOrder('sana', planned[1], 15, 'awaiting_confirmation');
  await makeOrder('emma', planned[3], 22, 'awaiting_confirmation');

  // older delivered orders so the loyalty tiers (12-month spend) match the demo story
  for (const cfg of planned) {
    if (!cfg.topUp) continue;
    const cur = (await q.query<any>(`select coalesce(sum(goods_total),0)::float s from orders where user_id = $1 and status = 'delivered' and placed_at > now() - interval '12 months'`, [(cust as any)[cfg.who]])).rows[0].s;
    let total = cur; let guard = 0;
    while (total < cfg.topUp && guard++ < 40) {
      const before = (await q.query<any>(`select count(*)::int n from orders`)).rows[0].n;
      await makeOrder(cfg.who, cfg, 24 * (45 + rand() * 280), 'delivered');
      const now = (await q.query<any>(`select coalesce(sum(goods_total),0)::float s from orders where user_id = $1 and status = 'delivered' and placed_at > now() - interval '12 months'`, [(cust as any)[cfg.who]])).rows[0].s;
      total = now; void before;
    }
  }
  void admin; void warehouse; void spend;
}

function variantCombos(p: SeedProduct): { colour: string; size: string | null; material: string | null }[] {
  const out: { colour: string; size: string | null; material: string | null }[] = [];
  for (const colour of p.colours) {
    if (p.sizes === 'shoe') for (const size of SHOE_SIZES) out.push({ colour, size, material: null });
    else if (p.sizes === 'belt') for (const size of BELT_SIZES) out.push({ colour, size, material: null });
    else if (p.materials?.length) for (const material of p.materials) out.push({ colour, size: null, material });
    else out.push({ colour, size: null, material: null });
  }
  return out;
}
