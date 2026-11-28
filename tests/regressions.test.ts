import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import { keylessPhoto, keylessSite, photoChain, PHOTO_IDS } from '../src/lib/photoUrls';
import path from 'node:path';
import { buildUrl, type ShopQuery } from '../src/lib/shopQuery';
import { photosFor, photoFor, siteImage, _resetPhotoCache } from '../src/lib/photos';
import { tokeniseCard, chargeToken } from '../src/lib/payments';

const q = (o: Partial<ShopQuery> = {}): ShopQuery => ({ sizes: [], colours: [], sort: 'new', ...o });

describe('shop query builder (was crashing /shop when filter chips existed)', () => {
  it('lives in a server-safe module (no "use client")', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/lib/shopQuery.ts'), 'utf8');
    expect(src).not.toMatch(/^\s*["']use client["']/m);
  });
  it('builds clean URLs', () => {
    expect(buildUrl(q())).toBe('/shop');
    expect(buildUrl(q({ sale: true }))).toBe('/shop?sale=1');
    expect(buildUrl(q({ category: 'shoes', sub: 'heels', sizes: ['4', '5'], colours: ['Black'], min: '1000', max: '9000', stock: true, sort: 'price_asc' })))
      .toBe('/shop?category=shoes&sub=heels&sizes=4%2C5&colours=Black&min=1000&max=9000&stock=1&sort=price_asc');
    expect(buildUrl(q({ q: 'a&b=c' }))).toBe('/shop?q=a%26b%3Dc');
  });
});

describe('product photos', () => {
  const dir = path.join(process.cwd(), 'public', 'products');
  const f = path.join(dir, 'ZZ-TEST-001.jpg');
  afterEach(() => { try { fs.unlinkSync(f); } catch { /* ignore */ } delete process.env.PRODUCT_PHOTOS; });
  it('admin URL wins over everything', () => { expect(photosFor('MS-HL-001', 'heels', 'https://x.test/a.jpg')).toEqual(['https://x.test/a.jpg']); });
  it('local file in public/products beats built-in photos', () => {
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, 'x'); _resetPhotoCache();
    expect(photoFor('ZZ-TEST-001', 'heels')).toBe('/api/photo/ZZ-TEST-001.jpg');
  });
  it('prototype photos only for sub-categories they depict, 3-photo gallery', () => {
    expect(photosFor('ZZ-HL-777', 'heels')).toHaveLength(3);
    expect(photosFor('ZZ-SN-777', 'sneakers')).toHaveLength(3);
    expect(photosFor('ZZ-WL-777', 'wallets')).toEqual([]);
    expect(photoFor('ZZ-JW-777', 'jewellery')).toBeNull();
  });
  it('is stable per product and can be switched off', () => {
    expect(photosFor('ZZ-HL-778', 'heels')).toEqual(photosFor('ZZ-HL-778', 'heels'));
    process.env.PRODUCT_PHOTOS = 'off';
    expect(photosFor('ZZ-HL-778', 'heels')).toEqual([]);
  });
});

describe('storefront photos', () => {
  it('site images fall back to prototype photos for categories, else a real keyword photo (hero/login) or null (tiles)', () => {
    const dir = path.join(process.cwd(), 'public', 'products'); const f = path.join(dir, 'site-zz-test.jpg');
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, 'x');
    _resetPhotoCache(); try { expect(siteImage('zz-test')).toBe('/api/photo/site-zz-test.jpg'); } finally { fs.unlinkSync(f); }
    _resetPhotoCache(); expect(siteImage('zz-none')).toBeNull();
    // hero: your downloaded site-hero.jpg when present (e.g. after the Unsplash download ran), otherwise the on-topic Pexels photo
    expect(siteImage('hero')).toMatch(/^(\/api\/photo\/site-hero\.\w+|https:\/\/.+pexels-photo-\d+\.jpeg.*)$/);
    expect(keylessSite('hero')).toMatch(/^https:\/\/.+pexels-photo-\d+\.jpeg/);
  });
  it('automatic photos are on-topic: same product type only, stable, never a random photo', () => {
    const a = photoChain('belts', 'MS-BE-001'); expect(a).toEqual(photoChain('belts', 'MS-BE-001'));
    const ids = PHOTO_IDS.belts.map(String);
    for (const u of a) expect(ids).toContain(u.match(/photos\/(\d+)\//)![1]);
    expect(a.every((u) => !/picsum|loremflickr/.test(u))).toBe(true);
    for (const sub of Object.keys(PHOTO_IDS)) expect(photoChain(sub, 'X').length).toBeGreaterThan(1);
    expect(keylessPhoto('backpack', 'MS-BP-001')).toMatch(/pexels-photo-\d+\.jpeg/);
  });
});

describe('sandbox payments', () => {
  const card = (n: string, extra = {}) => ({ number: n, expMonth: 12, expYear: 2035, cvc: '123', name: 'Test User', ...extra });
  it('approves 4242, declines 0002, insufficient 9995', async () => {
    const ok = await tokeniseCard(card('4242 4242 4242 4242'));
    expect(ok.last4).toBe('4242'); expect(ok.brand).toBe('Visa');
    expect((await chargeToken(ok.token, 100, 'PKR')).reference).toMatch(/^ch_test_/);
    await expect(chargeToken((await tokeniseCard(card('4000000000000002'))).token, 1, 'PKR')).rejects.toMatchObject({ status: 402, code: 'CARD_DECLINED' });
    await expect(chargeToken((await tokeniseCard(card('4000000000009995'))).token, 1, 'PKR')).rejects.toMatchObject({ status: 402 });
  });
  it('rejects bad number, expired card, bad cvc and tampered token', async () => {
    await expect(tokeniseCard(card('1234 5678 9012 3456'))).rejects.toMatchObject({ status: 422 });
    await expect(tokeniseCard(card('4242424242424242', { expYear: 2020 }))).rejects.toMatchObject({ status: 422 });
    await expect(tokeniseCard(card('4242424242424242', { cvc: '12' }))).rejects.toMatchObject({ status: 422 });
    await expect(chargeToken('tok_test_garbage', 1, 'PKR')).rejects.toMatchObject({ status: 402, code: 'CARD_TOKEN' });
  });
});

describe('speed-up changes (1.8.0) keep behaviour', () => {
  it('applies the performance indexes once and records it', async () => {
    const { db } = await import('../src/lib/db');
    const d = await db();
    const idx = (await d.query<{ indexname: string }>(`select indexname from pg_indexes where indexname in ('order_items_product_idx','variants_product_status_idx','cart_items_user_idx','wishlist_user_idx','products_status_idx')`)).rows;
    expect(idx.length).toBe(5);
    expect((await d.query(`select 1 from settings where key = 'perf_indexes_v1'`)).rowCount).toBe(1);
  });
  it('listProducts still returns colours and sizes (now in the same query)', async () => {
    const { listProducts } = await import('../src/lib/catalogue');
    const list = await listProducts({ category: 'shoes', limit: 6 }, { currency: 'PKR', rate: null, margin: 1.02 });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => p.colours.length > 0 && p.colours.every((c) => c.name && c.hex))).toBe(true);
    expect(list.some((p) => p.sizes.length > 0)).toBe(true);
  });
  it('vercel.json pins the functions next to the Supabase region', () => {
    const v = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'));
    expect(v.regions).toEqual(['bom1']);
  });
});
