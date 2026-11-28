import { describe, it, expect } from 'vitest';
import { priceCart, allocate } from '../src/lib/pricing';
import { DEFAULT_RULES } from '../src/lib/rules';
import { r2, fmt, pkrToGbp } from '../src/lib/money';

const base = { rules: DEFAULT_RULES, loyaltyTier: 'Bronze', loyaltyPct: 0 };

describe('Annexe A16 - worked examples', () => {
  it('Example 1: Pakistan, Silver, card', () => {
    const p = priceCart(
      [
        { key: 'heels', qty: 1, pricePkr: 8500, salePkr: null, category: 'shoes' },
        { key: 'tote', qty: 1, pricePkr: 12000, salePkr: null, category: 'handbags' },
        { key: 'scarf', qty: 1, pricePkr: 2000, salePkr: 1200, category: 'accessories' },
      ],
      { ...base, country: 'PK', rate: null, loyaltyTier: 'Silver', loyaltyPct: 5 },
    );
    expect(p.bundle).toBe(1200);
    expect(p.loyalty).toBe(965);
    expect(p.goodsTotal).toBe(19535);
    expect(p.delivery).toBe(0);
    expect(p.total).toBe(19535);
    expect(p.tax).toBe(2979.92);
    expect(p.discountTotal).toBe(2165);
    expect(p.capAmount).toBe(6150);
    expect(p.capped).toBe(false);
  });

  it('Example 2: UK, Bronze, card, rate 375', () => {
    const p = priceCart(
      [
        { key: 'boots', qty: 1, pricePkr: 15000, salePkr: null, category: 'shoes' },
        { key: 'clutch', qty: 1, pricePkr: 9000, salePkr: null, category: 'handbags' },
      ],
      { ...base, country: 'UK', rate: 375 },
    );
    expect(p.lines[0].unit).toBe(40.8);
    expect(p.lines[1].unit).toBe(24.48);
    expect(p.bundle).toBe(2.45);
    expect(p.goodsTotal).toBe(62.83);
    expect(p.delivery).toBe(2.99);
    expect(p.total).toBe(65.82);
    expect(p.tax).toBe(10.97);
  });
});

describe('rounding and formatting', () => {
  it('rounds half up', () => {
    expect(r2(2.448)).toBe(2.45);
    expect(r2(1.005)).toBe(1.01);
    expect(r2(0.125)).toBe(0.13);
  });
  it('formats currency with two decimals', () => {
    expect(fmt(12000, 'PKR')).toBe('Rs 12,000.00');
    expect(fmt(24.48, 'GBP')).toBe('£24.48');
    expect(fmt(0, 'GBP')).toBe('£0.00');
  });
  it('converts PKR to GBP with the 2% margin', () => {
    expect(pkrToGbp(9000, 375, 1.02)).toBe(24.48);
  });
});

describe('discount rules', () => {
  const shoe = { key: 's', qty: 1, pricePkr: 10000, salePkr: null, category: 'shoes' as const };
  const bag = { key: 'b', qty: 1, pricePkr: 10000, salePkr: null, category: 'handbags' as const };
  it('no bundle when the shoe is on sale', () => {
    const p = priceCart([{ ...shoe, salePkr: 8000 }, bag], { ...base, country: 'PK', rate: null });
    expect(p.bundle).toBe(0);
  });
  it('bundle applies to the cheapest bag, one unit only', () => {
    const p = priceCart([shoe, { ...bag, key: 'b1', pricePkr: 6000, qty: 2 }, { ...bag, key: 'b2', pricePkr: 9000 }], { ...base, country: 'PK', rate: null });
    expect(p.bundle).toBe(600);
  });
  it('caps steps 2-4 at 30% of full-price goods', () => {
    const p = priceCart([shoe, bag], {
      ...base, country: 'PK', rate: null, loyaltyTier: 'Gold', loyaltyPct: 10,
      promo: { code: 'BIG', kind: 'percentage', value: 40, minSpendPkr: 0 },
    });
    expect(p.fullPriceGoods).toBe(20000);
    expect(p.discountTotal).toBe(6000);
    expect(p.capped).toBe(true);
    expect(p.goodsTotal).toBe(14000);
  });
  it('rejects promo on sale-only carts and below minimum spend', () => {
    const onSale = priceCart([{ ...shoe, salePkr: 9000 }], { ...base, country: 'PK', rate: null, promo: { code: 'X', kind: 'percentage', value: 10, minSpendPkr: 0 } });
    expect(onSale.promoError).toMatch(/sale items/);
    const low = priceCart([shoe], { ...base, country: 'PK', rate: null, promo: { code: 'X', kind: 'percentage', value: 10, minSpendPkr: 20000 } });
    expect(low.promoError).toMatch(/minimum spend of Rs 20,000.00/);
  });
  it('fixed promo cannot exceed the eligible amount', () => {
    const p = priceCart([shoe], { ...base, country: 'PK', rate: null, promo: { code: 'F', kind: 'fixed', value: 99999, minSpendPkr: 0 } });
    expect(p.promo).toBeLessThanOrEqual(3000); // capped by the 30% rule
  });
  it('discount allocation adds up to the discount total', () => {
    const p = priceCart([shoe, bag, { ...shoe, key: 's2', pricePkr: 3333 }], { ...base, country: 'PK', rate: null, loyaltyPct: 5, loyaltyTier: 'Silver' });
    const total = p.lines.reduce((a, l) => a + l.discountAlloc, 0);
    expect(r2(total)).toBe(p.discountTotal);
  });
  it('allocate() distributes remainders exactly', () => {
    expect(allocate(1, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });
});

describe('delivery, COD, limits', () => {
  const item = (price: number) => [{ key: 'a', qty: 1, pricePkr: price, salePkr: null, category: 'accessories' as const }];
  it('Pakistan delivery bands', () => {
    expect(priceCart(item(4000), { ...base, country: 'PK', rate: null }).delivery).toBe(250);
    expect(priceCart(item(5000), { ...base, country: 'PK', rate: null }).delivery).toBe(150);
    expect(priceCart(item(9999.99), { ...base, country: 'PK', rate: null }).delivery).toBe(150);
    expect(priceCart(item(10000), { ...base, country: 'PK', rate: null }).delivery).toBe(0);
  });
  it('UK delivery bands', () => {
    // 40.80 GBP -> under 50
    expect(priceCart(item(15000), { ...base, country: 'UK', rate: 375 }).delivery).toBe(4.99);
  });
  it('COD adds Rs 100 (Pakistan only)', () => {
    const p = priceCart(item(6000), { ...base, country: 'PK', rate: null, cod: true });
    expect(p.codFee).toBe(100);
    expect(p.total).toBe(6250);
  });
  it('order limits', () => {
    expect(priceCart(item(1000), { ...base, country: 'PK', rate: null }).limits.ok).toBe(false);
    expect(priceCart(item(1500), { ...base, country: 'PK', rate: null }).limits.ok).toBe(true);
    expect(priceCart(item(600000), { ...base, country: 'PK', rate: null }).limits.ok).toBe(false);
  });
});
