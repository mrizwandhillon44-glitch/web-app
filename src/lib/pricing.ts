/**
 * Pricing engine - the single source of truth for cart, checkout, order amendment and invoices.
 * Pure functions only (no database), so it is unit-tested against the worked examples in Annexe A16.
 *
 * Order of calculation (A6):
 *   1. sale price replaces the normal price (sale items get no further discounts)
 *   2. bundle: cheapest full-price handbag gets 10% off when a full-price pair of shoes is present
 *   3. loyalty tier % on the remaining full-price goods
 *   4. one promo code (not valid on sale items)
 *   cap: steps 2-4 together may not exceed 30% of the full-price goods total
 * Then delivery (A7, on goods after discounts) + cash-on-delivery fee, and tax included in the total (A8).
 */
import { Currency, currencyForCountry, pkrToGbp, r2 } from './money';
import type { Rules } from './rules';

export type CategorySlug = 'shoes' | 'handbags' | 'accessories';
export type Country = 'PK' | 'UK';

export interface PriceLineIn {
  key: string | number;
  qty: number;
  pricePkr: number;
  salePkr: number | null;
  category: CategorySlug;
}
export interface PromoDef {
  code: string;
  kind: 'percentage' | 'fixed';
  value: number;          // percent, or PKR amount
  minSpendPkr: number;
}
export interface PricingCtx {
  country: Country;
  rate: number | null;    // PKR per GBP; required for UK
  rules: Rules;
  loyaltyPct: number;
  loyaltyTier: string;
  promo?: PromoDef | null;
  cod?: boolean;
}
export interface PricedLine {
  key: string | number;
  qty: number;
  listUnit: number;
  unit: number;
  isSale: boolean;
  lineTotal: number;
  discountAlloc: number;
  bundled: boolean;
}
export interface PricedCart {
  currency: Currency;
  country: Country;
  lines: PricedLine[];
  goodsSubtotal: number;       // after sale prices, before discounts
  fullPriceGoods: number;
  saleSavings: number;
  bundle: number;
  loyalty: number;
  loyaltyPct: number;
  loyaltyTier: string;
  promo: number;
  promoCode: string | null;
  promoError: string | null;
  capAmount: number;
  capped: boolean;
  discountTotal: number;
  goodsTotal: number;          // after discounts
  delivery: number;
  codFee: number;
  total: number;
  taxRate: number;
  tax: number;
  limits: { min: number; max: number; ok: boolean; message: string | null };
}

/** Split `amount` across weights (in cents) so the parts add up exactly. */
export function allocate(amount: number, weights: number[]): number[] {
  const cents = Math.round(amount * 100);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (cents === 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (cents * w) / sum);
  const floors = raw.map(Math.floor);
  let left = cents - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac);
  for (const o of order) { if (left <= 0) break; floors[o.i] += 1; left -= 1; }
  return floors.map((c) => c / 100);
}

const fmtMoney = (n: number, cur: Currency) =>
  (cur === 'GBP' ? '£' : 'Rs ') + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function priceCart(input: PriceLineIn[], ctx: PricingCtx): PricedCart {
  const { rules, country } = ctx;
  const currency = currencyForCountry(country);
  const conv = (pkr: number) => {
    if (currency === 'PKR') return r2(pkr);
    if (!ctx.rate) throw new Error('Exchange rate unavailable');
    return pkrToGbp(pkr, ctx.rate, rules.fxMarginMultiplier);
  };

  // Step 1 - sale prices
  const lines: PricedLine[] = input.map((l) => {
    const isSale = l.salePkr != null;
    const listUnit = conv(l.pricePkr);
    const unit = isSale ? conv(l.salePkr as number) : listUnit;
    return { key: l.key, qty: l.qty, listUnit, unit, isSale, lineTotal: r2(unit * l.qty), discountAlloc: 0, bundled: false };
  });
  const sum = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));
  const goodsSubtotal = sum(lines.map((l) => l.lineTotal));
  const fullIdx = lines.map((l, i) => (l.isSale ? -1 : i)).filter((i) => i >= 0);
  const fullPriceGoods = sum(fullIdx.map((i) => lines[i].lineTotal));
  const saleSavings = sum(lines.filter((l) => l.isSale).map((l) => r2((l.listUnit - l.unit) * l.qty)));

  // Step 2 - bundle
  let bundle = 0;
  let bundleIdx = -1;
  const hasShoes = fullIdx.some((i) => input[i].category === 'shoes');
  const bags = fullIdx.filter((i) => input[i].category === 'handbags');
  if (hasShoes && bags.length) {
    bundleIdx = bags.reduce((best, i) => (lines[i].unit < lines[best].unit ? i : best), bags[0]);
    bundle = r2((lines[bundleIdx].unit * rules.bundlePct) / 100); // one bag, one bundle per order
  }

  // Step 3 - loyalty on the remaining full-price goods
  let loyalty = r2(((fullPriceGoods - bundle) * ctx.loyaltyPct) / 100);

  // Step 4 - promo code
  let promo = 0;
  let promoError: string | null = null;
  let promoCode: string | null = null;
  if (ctx.promo) {
    const base = r2(fullPriceGoods - bundle - loyalty);
    const min = ctx.promo.minSpendPkr > 0 ? conv(ctx.promo.minSpendPkr) : 0;
    if (!fullIdx.length) promoError = 'This code cannot be used on sale items.';
    else if (goodsSubtotal < min) promoError = `This code needs a minimum spend of ${fmtMoney(min, currency)}.`;
    else {
      promoCode = ctx.promo.code;
      promo = ctx.promo.kind === 'percentage' ? r2((base * ctx.promo.value) / 100) : Math.min(conv(ctx.promo.value), base);
    }
  }

  // Cap: steps 2-4 together <= cap% of full-price goods. Trim the last-applied discount first.
  const capAmount = r2((fullPriceGoods * rules.discountCapPct) / 100);
  let capped = false;
  let over = r2(bundle + loyalty + promo - capAmount);
  if (over > 0) {
    capped = true;
    const cut = (v: number) => { const c = Math.min(v, over); over = r2(over - c); return r2(v - c); };
    promo = cut(promo); loyalty = cut(loyalty); bundle = cut(bundle);
  }
  const bundleF = bundle, loyaltyF = loyalty, promoF = promo;
  const discountTotal = r2(bundleF + loyaltyF + promoF);
  const goodsTotal = r2(goodsSubtotal - discountTotal);

  // Allocate discounts to lines (used to work out refunds)
  if (bundleIdx >= 0 && bundleF > 0) { lines[bundleIdx].bundled = true; lines[bundleIdx].discountAlloc = bundleF; }
  const weights = fullIdx.map((i) => Math.round((lines[i].lineTotal - lines[i].discountAlloc) * 100));
  const shared = allocate(r2(loyaltyF + promoF), weights);
  fullIdx.forEach((i, k) => { lines[i].discountAlloc = r2(lines[i].discountAlloc + shared[k]); });

  // Delivery (A7) and COD fee (A9)
  let delivery = 0;
  if (lines.length) {
    const band = rules.delivery[country].find((b) => goodsTotal < b.below);
    delivery = band ? band.fee : 0;
  }
  const codFee = ctx.cod && country === 'PK' && lines.length ? rules.cod.fee : 0;
  const total = r2(goodsTotal + delivery + codFee);

  // Tax is included in prices: tax = total x rate / (100 + rate)  (A8)
  const taxRate = rules.tax[country];
  const tax = r2((total * taxRate) / (100 + taxRate));

  // Order limits (A5)
  const lim = rules.limits[country];
  let message: string | null = null;
  if (lines.length && goodsTotal < lim.min) message = `The minimum order is ${fmtMoney(lim.min, currency)} (goods after discounts).`;
  else if (goodsTotal > lim.max) message = `The maximum order is ${fmtMoney(lim.max, currency)} (goods after discounts).`;

  return {
    currency, country, lines, goodsSubtotal, fullPriceGoods, saleSavings,
    bundle: bundleF, loyalty: loyaltyF, loyaltyPct: ctx.loyaltyPct, loyaltyTier: ctx.loyaltyTier,
    promo: promoF, promoCode, promoError, capAmount, capped, discountTotal, goodsTotal,
    delivery, codFee, total, taxRate, tax,
    limits: { min: lim.min, max: lim.max, ok: message === null && lines.length > 0, message },
  };
}
