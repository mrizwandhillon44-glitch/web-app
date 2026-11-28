/** Administrator catalogue management (A1): create, edit, hide and discontinue products, variants and categories. */
import { z } from 'zod';
import { db } from './db';
import { HttpError } from './errors';
import { slugify } from './util';
import { COLOURS } from './catalogData';
import { moveStock } from './stock';
import { getRules } from './rules';
import type { SessionUser } from './auth';
import { staffActor } from './orders';

export const productSchema = z.object({
  name: z.string().trim().min(3, 'Enter a product name').max(120),
  code: z.string().trim().min(3, 'Enter a product code').max(30).regex(/^[A-Za-z0-9-]+$/, 'Letters, numbers and dashes only'),
  subcategoryId: z.coerce.number().int().positive('Choose a sub-category'),
  description: z.string().trim().max(1000).default(''),
  pricePkr: z.coerce.number().positive('Enter a price greater than 0').max(5_000_000),
  salePricePkr: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().positive().nullable()),
  material: z.string().trim().max(60).optional().default(''),
  imageUrl: z.preprocess((v) => (v === '' ? null : v), z.string().trim().url('Enter a valid https image URL').startsWith('https://', 'Image URL must start with https://').nullable().optional()),
  isReturnable: z.boolean().optional().default(true),
}).superRefine((v, ctx) => {
  if (v.salePricePkr != null && v.salePricePkr >= v.pricePkr) ctx.addIssue({ code: 'custom', path: ['salePricePkr'], message: 'The sale price must be lower than the normal price' });
});

export async function listAdminProducts() {
  const d = await db();
  return (await d.query<any>(
    `select p.id, p.code, p.slug, p.name, p.price_pkr, p.sale_price_pkr, p.status, c.name category, s.name subcategory, p.subcategory_id,
            (select count(*)::int from variants v where v.product_id = p.id) variants,
            coalesce((select sum(greatest(stock_on_hand - stock_reserved,0)) from variants v where v.product_id = p.id and v.status = 'active'),0)::int available
     from products p join categories c on c.id = p.category_id join subcategories s on s.id = p.subcategory_id order by p.created_at desc, p.id desc`)).rows;
}

export async function getAdminProduct(id: number) {
  const d = await db();
  const p = (await d.query<any>(`select p.*, c.slug cat_slug from products p join categories c on c.id = p.category_id where p.id = $1`, [id])).rows[0];
  if (!p) return null;
  p.variants = (await d.query<any>(`select * from variants where product_id = $1 order by id`, [id])).rows;
  return p;
}

export async function saveProduct(staff: SessionUser, id: number | null, input: unknown) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage products.');
  const v = productSchema.parse(input);
  const d = await db();
  const sub = (await d.query<any>(`select id, category_id from subcategories where id = $1`, [v.subcategoryId])).rows[0];
  if (!sub) throw new HttpError(422, 'Choose a sub-category', { subcategoryId: 'Choose a sub-category' });
  const dup = (await d.query<any>(`select id from products where upper(code) = upper($1) and id <> $2`, [v.code, id ?? 0])).rows[0];
  if (dup) throw new HttpError(422, 'That product code is already in use', { code: 'Already in use' });
  if (id) {
    await d.query(`update products set name=$2, code=$3, category_id=$4, subcategory_id=$5, description=$6, price_pkr=$7, sale_price_pkr=$8, material=$9, image_url=$10, is_returnable=$11 where id=$1`,
      [id, v.name, v.code, sub.category_id, v.subcategoryId, v.description, v.pricePkr, v.salePricePkr, v.material || null, v.imageUrl ?? null, v.isReturnable]);
    return { id };
  }
  let slug = slugify(v.name); let n = 1;
  while ((await d.query(`select 1 from products where slug = $1`, [slug])).rowCount) slug = `${slugify(v.name)}-${++n}`;
  const r = await d.query<any>(
    `insert into products(code,slug,name,category_id,subcategory_id,description,price_pkr,sale_price_pkr,material,image_url,is_returnable,status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'hidden') returning id`,
    [v.code, slug, v.name, sub.category_id, v.subcategoryId, v.description, v.pricePkr, v.salePricePkr, v.material || null, v.imageUrl ?? null, v.isReturnable]);
  return { id: r.rows[0].id as number };
}

export async function setProductStatus(staff: SessionUser, id: number, status: 'active' | 'hidden' | 'discontinued') {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage products.');
  if (!['active', 'hidden', 'discontinued'].includes(status)) throw new HttpError(422, 'Invalid status');
  const d = await db();
  if (status === 'active') {
    const n = (await d.query<any>(`select count(*)::int n from variants where product_id = $1 and status = 'active'`, [id])).rows[0].n;
    if (!n) throw new HttpError(422, 'Add at least one active variant before publishing this product.');
  }
  await d.query(`update products set status = $2 where id = $1`, [id, status]);
}

const variantSchema = z.object({
  colour: z.string().trim().min(2, 'Enter a colour'),
  size: z.string().trim().max(10).optional().default(''),
  material: z.string().trim().max(40).optional().default(''),
  openingStock: z.coerce.number().int().min(0).max(100000).default(0),
});
export async function addVariant(staff: SessionUser, productId: number, input: unknown) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage products.');
  const v = variantSchema.parse(input);
  const d = await db(); const rules = await getRules();
  const p = (await d.query<any>(`select code from products where id = $1`, [productId])).rows[0];
  if (!p) throw new HttpError(404, 'Product not found');
  const col = COLOURS[v.colour] ?? COLOURS[Object.keys(COLOURS).find((k) => k.toLowerCase() === v.colour.toLowerCase()) ?? ''] ?? { hex: '#8A8F98', family: 'neutral' };
  const sku = `${p.code}-${v.colour.slice(0, 3).toUpperCase()}${v.size ? '-' + v.size.replace(/\s/g, '') : ''}${v.material ? '-' + v.material.replace(/\s/g, '').slice(0, 3).toUpperCase() : ''}`;
  if ((await d.query(`select 1 from variants where sku = $1`, [sku])).rowCount) throw new HttpError(422, `A variant with SKU ${sku} already exists.`, { colour: 'Variant already exists' });
  await d.tx(async (q) => {
    const id = (await q.query<any>(`insert into variants(product_id,sku,size,colour,colour_hex,colour_family,material) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [productId, sku, v.size || null, v.colour, col.hex, col.family, v.material || null])).rows[0].id;
    if (v.openingStock > 0) await moveStock(q, rules.lowStockThreshold, { variantId: id, dOnHand: v.openingStock, dReserved: 0, event: 'initial_stock', reason: 'Opening stock', actor: staffActor(staff) });
  });
}
export async function setVariantStatus(staff: SessionUser, variantId: number, status: 'active' | 'hidden' | 'discontinued') {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage products.');
  const d = await db();
  await d.query(`update variants set status = $2 where id = $1`, [variantId, status]);
}

export async function listCategoriesAdmin() {
  const d = await db();
  const cats = (await d.query<any>(`select * from categories order by sort_order, id`)).rows;
  const subs = (await d.query<any>(`select * from subcategories order by sort_order, id`)).rows;
  return cats.map((c) => ({ ...c, subs: subs.filter((s) => s.category_id === c.id) }));
}
export async function saveCategory(staff: SessionUser, input: { id?: number; name: string; description?: string; isActive?: boolean }) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage categories.');
  if (!input.name?.trim()) throw new HttpError(422, 'Enter a category name', { name: 'Required' });
  const d = await db();
  if (input.id) await d.query(`update categories set name=$2, description=$3, is_active=$4 where id=$1`, [input.id, input.name.trim(), input.description ?? '', input.isActive ?? true]);
  else await d.query(`insert into categories(slug,name,description,sort_order) values ($1,$2,$3,(select coalesce(max(sort_order),0)+1 from categories))`, [slugify(input.name), input.name.trim(), input.description ?? '']);
}
export async function saveSubcategory(staff: SessionUser, input: { categoryId: number; name: string }) {
  if (staff.role !== 'admin') throw new HttpError(403, 'Only administrators can manage categories.');
  if (!input.name?.trim()) throw new HttpError(422, 'Enter a sub-category name', { name: 'Required' });
  const d = await db();
  await d.query(`insert into subcategories(category_id,slug,name,sort_order) values ($1,$2,$3,(select coalesce(max(sort_order),0)+1 from subcategories where category_id=$1)) on conflict do nothing`,
    [input.categoryId, slugify(input.name), input.name.trim()]);
}
