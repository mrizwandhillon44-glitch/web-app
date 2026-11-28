import { fmt, type Currency } from "@/lib/money";
import type { PricedCart } from "@/lib/pricing";

/** Order summary rows (A6-A8): discounts in order, delivery, COD fee, total and the tax included in it. */
export default function Summary({ p, estimate }: { p: PricedCart; estimate?: boolean }) {
  const c: Currency = p.currency;
  return (
    <div>
      <div className="sum-row"><span>Goods ({p.lines.reduce((a, l) => a + l.qty, 0)} item{p.lines.reduce((a, l) => a + l.qty, 0) === 1 ? "" : "s"})</span><span className="v">{fmt(p.goodsSubtotal, c)}</span></div>
      {p.bundle > 0 && <div className="sum-row disc"><span>Bundle offer (shoes + bag)</span><span className="v">−{fmt(p.bundle, c)}</span></div>}
      {p.loyalty > 0 && <div className="sum-row disc"><span>{p.loyaltyTier} loyalty ({p.loyaltyPct}%)</span><span className="v">−{fmt(p.loyalty, c)}</span></div>}
      {p.promo > 0 && <div className="sum-row disc"><span>Promo {p.promoCode}</span><span className="v">−{fmt(p.promo, c)}</span></div>}
      {p.saleSavings > 0 && <div className="sum-row sub"><span>Already saved with sale prices</span><span className="v">{fmt(p.saleSavings, c)}</span></div>}
      {p.capped && <div className="note info mt-1 xs">Discounts are capped at {Math.round((p.capAmount / (p.fullPriceGoods || 1)) * 100)}% of full-price goods.</div>}
      <div className="sum-row"><span>Delivery{estimate ? " (estimate)" : ""}</span><span className="v">{p.delivery === 0 ? "Free" : fmt(p.delivery, c)}</span></div>
      {p.codFee > 0 && <div className="sum-row"><span>Cash on delivery fee</span><span className="v">{fmt(p.codFee, c)}</span></div>}
      <div className="sum-row total"><span>Total</span><span className="v">{fmt(p.total, c)}</span></div>
      <div className="sum-row sub"><span>Includes {p.country === "UK" ? "VAT" : "sales tax"} ({p.taxRate}%)</span><span className="v">{fmt(p.tax, c)}</span></div>
    </div>
  );
}
