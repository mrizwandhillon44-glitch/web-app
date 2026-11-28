/** Catalogue queries for the storefront (A1, A12, A15). */
import { cache } from 'react';
import { photoFor, photosFor } from './photos';
import { db } from './db';
import { Currency, pkrToGbp, r2 } from './money';
import { getRules } from './rules';
import { getRate } from './fx';
import { cookies } from 'next/headers';
import { getSessionOnce } from './auth';

export interface PriceCtx { currency: Currency; rate: number | null; margin: number; fxMessage?: string }

/** Which currency to display: logged-in customers follow their region; guests follow the header toggle (cookie). */
/** Price context (currency, rate, margin): looked up once per page render and shared by layout, page and metadata. */
export const getPriceCtx = cache(async function getPriceCtx(forceCurrency?: Currency): Promise<PriceCtx> {
  const [rules, user, jar] = await Promise.all([getRules(), getSessionOnce(), cookies()]);
  let currency: Currency = forceCurrency ?? (user && user.role === 'customer' ? (user.region === 'UK' ? 'GBP' : 'PKR') : (jar.get('ms_cur')?.value === 'GBP' ? 'GBP' : 'PKR'));
  let rate: number | null = null;
  let fxMessage: string | undefined;
  if (currency === 'GBP') {
    const r = await getRate();
    if (r.usable && r.rate) rate = r.rate;
    else { currency = 'PKR'; fxMessage = r.message; }
  }
  return { currency, rate, margin: rules.fxMarginMultiplier, fxMessage };
});
export const conv = (pkr: number, c: PriceCtx) => (c.currency === 'GBP' && c.rate ? pkrToGbp(pkr, c.rate, c.margin) : r2(pkr));

export interface ProductCardDTO {
  id: number; slug: string; code: string; name: string;
  categorySlug: string; categoryName: string; subSlug: string; subName: string;
  price: number; sale: number | null; currency: Currency;
  pricePkr: number; salePkr: number | null;
  colours: { name: string; hex: string }[]; sizes: string[];
  available: number; sold: number; isNew: boolean; imageUrl: string | null; createdAt: string;
}

export interface ListFilters {
  category?: string; sub?: string; q?: string; sizes?: string[]; colours?: string[];
  min?: number; max?: number; inStock?: boolean; onSale?: boolean;
  sort?: 'new' | 'price_asc' | 'price_desc' | 'best'; limit?: number; ids?: number[]; isNewOnly?: boolean;
}

const SIZE_ORDER = ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'S', 'M', 'L'];
export const sortSizes = (s: string[]) => [...s].sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b));

export async function listProducts(f: ListFilters, ctx: PriceCtx): Promise<ProductCardDTO[]> {
  const d = await db();
  const where: string[] = [`p.status = 'active'`, `c.is_active`];
  const params: unknown[] = [];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (f.category) where.push(`c.slug = ${add(f.category)}`);
  if (f.sub) where.push(`s.slug = ${add(f.sub)}`);
  if (f.ids) where.push(`p.id = any(${add(f.ids)}::int[])`);
  if (f.q) {
    const t = add(`%${f.q.replace(/[%_]/g, '')}%`);
    where.push(`(p.name ilike ${t} or p.code ilike ${t} or p.description ilike ${t} or s.name ilike ${t} or c.name ilike ${t})`);
  }
  if (f.onSale) where.push(`p.sale_price_pkr is not null`);
  if (f.isNewOnly) where.push(`p.created_at > now() - interval '14 days'`);
  if (f.sizes?.length) where.push(`exists (select 1 from variants v where v.product_id = p.id and v.status = 'active' and v.size = any(${add(f.sizes)}::text[]))`);
  if (f.colours?.length) where.push(`exists (select 1 from variants v where v.product_id = p.id and v.status = 'active' and v.colour = any(${add(f.colours)}::text[]))`);
  const toPkr = (x: number) => (ctx.currency === 'GBP' && ctx.rate ? (x / ctx.margin) * ctx.rate : x);
  if (f.min != null && f.min > 0) where.push(`coalesce(p.sale_price_pkr, p.price_pkr) >= ${add(toPkr(f.min) - 0.005)}`);
  if (f.max != null && f.max > 0) where.push(`coalesce(p.sale_price_pkr, p.price_pkr) <= ${add(toPkr(f.max) + 0.005)}`);

  const order = {
    new: 't.created_at desc, t.id desc', price_asc: 't.eff asc', price_desc: 't.eff desc', best: 't.sold desc, t.created_at desc',
  }[f.sort ?? 'new'];
  const outer = f.inStock ? 'where t.avail > 0' : '';
  const sql = `
    select * from (
      select p.id, p.slug, p.code, p.name, p.price_pkr, p.sale_price_pkr, p.created_at, p.image_url,
             coalesce(p.sale_price_pkr, p.price_pkr) as eff,
             c.slug cat_slug, c.name cat_name, s.slug sub_slug, s.name sub_name,
             coalesce((select sum(greatest(v.stock_on_hand - v.stock_reserved, 0)) from variants v where v.product_id = p.id and v.status = 'active'), 0)::int as avail,
             coalesce((select sum(oi.qty) from order_items oi join orders o on o.id = oi.order_id where oi.product_id = p.id and o.status <> 'cancelled'), 0)::int as sold,
             coalesce((select json_agg(json_build_object('colour', v.colour, 'hex', v.colour_hex, 'size', v.size) order by v.id) from variants v where v.product_id = p.id and v.status = 'active'), '[]'::json) as vs
      from products p join categories c on c.id = p.category_id join subcategories s on s.id = p.subcategory_id
      where ${where.join(' and ')}
    ) t ${outer}
    order by (t.avail = 0), ${order}
    ${f.limit ? `limit ${Math.floor(f.limit)}` : ''}`;
  const rows = (await d.query<any>(sql, params)).rows;
  if (!rows.length) return [];
  // Colours and sizes come back with the product rows (one query per list instead of two).
  const byP = new Map<number, { colours: Map<string, string>; sizes: Set<string> }>();
  for (const r of rows) {
    const e = { colours: new Map<string, string>(), sizes: new Set<string>() };
    const vs: { colour: string; hex: string; size: string | null }[] = typeof r.vs === 'string' ? JSON.parse(r.vs) : r.vs;
    for (const v of vs) { e.colours.set(v.colour, v.hex); if (v.size) e.sizes.add(v.size); }
    byP.set(r.id, e);
  }
  return rows.map((r): ProductCardDTO => {
    const e = byP.get(r.id);
    const created = new Date(r.created_at);
    return {
      id: r.id, slug: r.slug, code: r.code, name: r.name,
      categorySlug: r.cat_slug, categoryName: r.cat_name, subSlug: r.sub_slug, subName: r.sub_name,
      pricePkr: r.price_pkr, salePkr: r.sale_price_pkr,
      price: conv(r.price_pkr, ctx), sale: r.sale_price_pkr != null ? conv(r.sale_price_pkr, ctx) : null, currency: ctx.currency,
      colours: e ? [...e.colours].map(([name, hex]) => ({ name, hex })) : [], sizes: e ? sortSizes([...e.sizes]) : [],
      available: r.avail, sold: r.sold, isNew: Date.now() - created.getTime() < 14 * 864e5, imageUrl: photoFor(r.code, r.sub_slug, r.image_url), createdAt: created.toISOString(),
    };
  });
}

export interface VariantDTO { id: number; sku: string; size: string | null; colour: string; colourHex: string; material: string | null; available: number }
export interface ProductDetailDTO extends Omit<ProductCardDTO, 'colours' | 'sizes' | 'sold' | 'available'> {
  description: string; material: string | null; isReturnable: boolean; variants: VariantDTO[]; available: number; images: string[];
}

/** Looked up once per page render (the page and its metadata both need it). */
export const getProduct = cache(async function getProduct(slug: string, ctx: PriceCtx): Promise<ProductDetailDTO | null> {
  const d = await db();
  const p = (await d.query<any>(
    `select p.*, c.slug cat_slug, c.name cat_name, s.slug sub_slug, s.name sub_name
     from products p join categories c on c.id = p.category_id join subcategories s on s.id = p.subcategory_id
     where p.slug = $1 and p.status = 'active'`, [slug])).rows[0];
  if (!p) return null;
  const vs = (await d.query<any>(
    `select id, sku, size, colour, colour_hex, material, stock_on_hand, stock_reserved from variants where product_id = $1 and status = 'active' order by id`, [p.id])).rows;
  const variants: VariantDTO[] = vs.map((v) => ({
    id: v.id, sku: v.sku, size: v.size, colour: v.colour, colourHex: v.colour_hex, material: v.material,
    available: Math.max(0, v.stock_on_hand - v.stock_reserved),
  }));
  return {
    id: p.id, slug: p.slug, code: p.code, name: p.name, description: p.description, material: p.material, isReturnable: p.is_returnable,
    categorySlug: p.cat_slug, categoryName: p.cat_name, subSlug: p.sub_slug, subName: p.sub_name,
    pricePkr: p.price_pkr, salePkr: p.sale_price_pkr, price: conv(p.price_pkr, ctx),
    sale: p.sale_price_pkr != null ? conv(p.sale_price_pkr, ctx) : null, currency: ctx.currency,
    isNew: Date.now() - new Date(p.created_at).getTime() < 14 * 864e5, imageUrl: photoFor(p.code, p.sub_slug, p.image_url), images: photosFor(p.code, p.sub_slug, p.image_url), createdAt: new Date(p.created_at).toISOString(),
    variants, available: variants.reduce((a, v) => a + v.available, 0),
  };
});

/** Live availability for polling (A12). */
export async function availabilityFor(variantIds: number[]) {
  if (!variantIds.length) return {};
  const d = await db();
  const rows = (await d.query<any>(
    `select id, stock_on_hand, stock_reserved from variants where id = any($1::int[])`, [variantIds.slice(0, 200)])).rows;
  return Object.fromEntries(rows.map((r) => [r.id, Math.max(0, r.stock_on_hand - r.stock_reserved)]));
}
export async function availabilityByProduct(productIds: number[]) {
  if (!productIds.length) return {};
  const d = await db();
  const rows = (await d.query<any>(
    `select product_id, coalesce(sum(greatest(stock_on_hand - stock_reserved,0)),0)::int a from variants
     where product_id = any($1::int[]) and status = 'active' group by product_id`, [productIds.slice(0, 200)])).rows;
  return Object.fromEntries(rows.map((r) => [r.product_id, r.a]));
}

export async function getFacets(category: string | undefined, ctx: PriceCtx) {
  const d = await db();
  const cond = category ? `and c.slug = $1` : '';
  const args = category ? [category] : [];
  const base = `from variants v join products p on p.id = v.product_id join categories c on c.id = p.category_id
                where v.status = 'active' and p.status = 'active' ${cond}`;
  // The three lookups are independent: run them together.
  const [sizeRows, colourRows, prRows] = await Promise.all([
    d.query<any>(`select distinct v.size ${base} and v.size is not null`, args),
    d.query<any>(`select distinct v.colour, v.colour_hex ${base}`, args),
    d.query<any>(
      `select min(coalesce(p.sale_price_pkr,p.price_pkr)) lo, max(coalesce(p.sale_price_pkr,p.price_pkr)) hi
       from products p join categories c on c.id = p.category_id where p.status='active' ${cond}`, args),
  ]);
  const sizes = sizeRows.rows.map((r) => r.size as string);
  const colours = colourRows.rows.map((r) => ({ name: r.colour as string, hex: r.colour_hex as string }));
  const pr = prRows.rows[0];
  return {
    sizes: sortSizes(sizes), colours: colours.sort((a, b) => a.name.localeCompare(b.name)),
    minPrice: Math.floor(conv(pr?.lo ?? 0, ctx)), maxPrice: Math.ceil(conv(pr?.hi ?? 0, ctx)),
  };
}

export async function getCategories() {
  const d = await db();
  const [catRes, subRes] = await Promise.all([
    d.query<any>(`select * from categories where is_active order by sort_order, id`),
    d.query<any>(`select * from subcategories order by sort_order, id`),
  ]);
  const cats = catRes.rows, subs = subRes.rows;
  return cats.map((c) => ({ id: c.id, slug: c.slug as string, name: c.name as string, description: c.description as string,
    subs: subs.filter((s) => s.category_id === c.id).map((s) => ({ slug: s.slug as string, name: s.name as string })) }));
}

export async function searchSuggest(q: string, ctx: PriceCtx) {
  if (q.trim().length < 2) return [];
  return listProducts({ q: q.trim(), limit: 6, sort: 'best' }, ctx);
}

const COMPLEMENT: Record<string, string[]> = { shoes: ['handbags', 'accessories'], handbags: ['shoes', 'accessories'], accessories: ['shoes', 'handbags'] };

/** A15: up to 4 in-stock products from a complementary category, within +/-30% of price, same colour family first, then best-selling (30 days). */
export async function recommend(basisProductId: number, excludeProductIds: number[], ctx: PriceCtx): Promise<ProductCardDTO[]> {
  const d = await db();
  const base = (await d.query<any>(
    `select p.id, c.slug cat_slug, coalesce(p.sale_price_pkr, p.price_pkr) eff from products p join categories c on c.id = p.category_id where p.id = $1`, [basisProductId])).rows[0];
  if (!base) return [];
  const fams = (await d.query<any>(`select distinct colour_family f from variants where product_id = $1`, [basisProductId])).rows.map((r) => r.f);
  const ex = [...new Set([...excludeProductIds, basisProductId])];
  const rows = (await d.query<any>(
    `select * from (
       select p.id,
         coalesce(p.sale_price_pkr, p.price_pkr) eff,
         coalesce((select sum(greatest(v.stock_on_hand - v.stock_reserved,0)) from variants v where v.product_id = p.id and v.status='active'),0)::int avail,
         exists (select 1 from variants v where v.product_id = p.id and v.status='active' and v.colour_family = any($4::text[])) as fam,
         coalesce((select sum(oi.qty) from order_items oi join orders o on o.id = oi.order_id
                   where oi.product_id = p.id and o.status <> 'cancelled' and o.placed_at > now() - interval '30 days'),0)::int sold30
       from products p join categories c on c.id = p.category_id
       where p.status = 'active' and c.slug = any($1::text[]) and not (p.id = any($2::int[]))
     ) t
     where t.avail > 0 and t.eff between $3::numeric * 0.7 and $3::numeric * 1.3
     order by t.fam desc, t.sold30 desc, t.id limit 4`,
    [COMPLEMENT[base.cat_slug] ?? [], ex, base.eff, fams])).rows;
  if (!rows.length) return [];
  const list = await listProducts({ ids: rows.map((r) => r.id) }, ctx);
  const rank = new Map<number, number>(rows.map((r, i) => [r.id as number, i]));
  return list.sort((a, b) => (rank.get(a.id)! - rank.get(b.id)!));
}
