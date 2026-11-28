import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/ui";
import SizeGuide from "@/components/SizeGuide";
import { getRules } from "@/lib/rules";
import { fmt } from "@/lib/money";
export const metadata: Metadata = { title: "About & help" };

export default async function About() {
  const r = await getRules();
  const band = (cur: "PK" | "UK") => {
    const b = r.delivery[cur]; const c = cur === "PK" ? "PKR" : "GBP";
    const rows = b.map((x, i) => ({ label: i === 0 ? `Under ${fmt(x.below, c)}` : `${fmt(b[i - 1].below, c)} to ${fmt(x.below - 0.01, c)}`, fee: fmt(x.fee, c) }));
    rows.push({ label: `${fmt(b[b.length - 1].below, c)} or more`, fee: "Free" });
    return rows;
  };
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "About & help" }]} />
      <section className="section-sm"><div className="container" style={{ maxWidth: 900 }}>
        <h1 className="h1 mb-1">About Maison Sole</h1>
        <p className="lg muted mb-4">A fashion retailer selling ladies&rsquo; footwear, handbags and accessories from high-street stores in Pakistan, now shipping to the United Kingdom.</p>

        <div className="card mb-3" id="how-it-works"><h2 className="h3 mb-2">How ordering works</h2>
          <ol className="timeline">{[["You order", "Your items are reserved so nobody else can buy them."], ["We confirm", `A team member contacts you within ${r.confirmHours} hours (${r.bankTransferHours} for bank transfer) before anything is processed.`], ["We prepare and dispatch", "Picked, packed and handed to the courier. You get the tracking number by email and SMS."], ["You receive it", `Return unworn items within ${r.returnDays} days.`]].map(([t, d], i) => <li key={i} className={`tl${i === 0 ? " now" : ""}`}><h4>{t}</h4><p>{d}</p></li>)}</ol>
          <p className="sm muted mt-2">Stock is held once per size and colour and shared between our tills and this website, so what you see is what we have: <em>available = on hand − reserved</em>.</p></div>

        <div className="card mb-3" id="delivery"><h2 className="h3 mb-2">Delivery &amp; payment</h2>
          <div className="grid g-sm-2">
            <div><h3 className="h4 mb-1">Pakistan (Rs)</h3><div className="table-wrap"><table className="tbl" style={{ minWidth: 280 }}><thead><tr><th>Goods after discounts</th><th className="num">Delivery</th></tr></thead><tbody>{band("PK").map((x) => <tr key={x.label}><td>{x.label}</td><td className="num">{x.fee}</td></tr>)}</tbody></table></div></div>
            <div><h3 className="h4 mb-1">United Kingdom (£)</h3><div className="table-wrap"><table className="tbl" style={{ minWidth: 280 }}><thead><tr><th>Goods after discounts</th><th className="num">Delivery</th></tr></thead><tbody>{band("UK").map((x) => <tr key={x.label}><td>{x.label}</td><td className="num">{x.fee}</td></tr>)}</tbody></table></div></div>
          </div>
          <ul className="sm muted mt-2" style={{ paddingLeft: "1.1rem" }}>
            <li>Card payments are accepted in Pakistan and the UK.</li>
            <li>Cash on delivery: Pakistan only, orders up to {fmt(r.cod.maxOrderPkr, "PKR")}, plus a {fmt(r.cod.fee, "PKR")} fee.</li>
            <li>Bank transfer: Pakistan only; payment must arrive within {r.bankTransferHours} hours or the order is cancelled.</li>
            <li>Prices include tax: {r.tax.PK}% sales tax (Pakistan) or {r.tax.UK}% VAT (UK), shown on your receipt.</li>
            <li>UK prices are converted from PKR using a live exchange rate plus a {Math.round((r.fxMarginMultiplier - 1) * 100)}% conversion margin, locked for {r.rateLockMinutes} minutes at checkout.</li>
            <li>Minimum order {fmt(r.limits.PK.min, "PKR")} / {fmt(r.limits.UK.min, "GBP")}; maximum {fmt(r.limits.PK.max, "PKR")} / {fmt(r.limits.UK.max, "GBP")}; up to {r.limits.maxQtyPerVariant} of one item per order.</li>
          </ul></div>

        <div className="card mb-3" id="discounts"><h2 className="h3 mb-2">Offers &amp; loyalty</h2>
          <p className="sm muted">Applied in this order: sale price → bundle ({r.bundlePct}% off the cheapest full-price handbag when you also buy full-price shoes) → loyalty tier → one promo code. Together the bundle, loyalty and promo discounts never exceed {r.discountCapPct}% of full-price goods. Sale items receive no further discounts.</p>
          <div className="table-wrap mt-2"><table className="tbl" style={{ minWidth: 320 }}><thead><tr><th>Tier</th><th>12-month spend</th><th className="num">Discount</th></tr></thead><tbody>{r.loyalty.map((t, i, a) => <tr key={t.tier}><td>{t.tier}</td><td>{i === a.length - 1 ? `${fmt(t.minSpendPkr, "PKR")} or more` : i === 0 ? `Under ${fmt(a[1].minSpendPkr, "PKR")}` : `${fmt(t.minSpendPkr, "PKR")} to ${fmt(a[i + 1].minSpendPkr - 0.01, "PKR")}`}</td><td className="num">{t.pct}%</td></tr>)}</tbody></table></div></div>

        <div className="card mb-3" id="returns"><h2 className="h3 mb-2">Cancellations &amp; returns</h2>
          <ul className="sm muted" style={{ paddingLeft: "1.1rem" }}>
            <li>Cancel online until your order reaches Picking &amp; Packing; after that contact us.</li>
            <li>Returns within {r.returnDays} days of delivery for unworn items in original packaging. Request one from your order page.</li>
            <li>Full-price items are refunded to your original payment method; sale items are exchanged or refunded as store credit.</li>
            <li>Delivery charges are refunded only if the item is faulty or incorrect.</li>
            <li>Earrings and other pierced jewellery cannot be returned for hygiene reasons.</li>
          </ul></div>

        <div className="card mb-3" id="size-guide"><h2 className="h3 mb-2">Size guide</h2><div className="grid g-sm-2"><div><h3 className="h4 mb-1">Shoes</h3><SizeGuide /></div><div><h3 className="h4 mb-1">Belts</h3><SizeGuide belts /></div></div></div>

        <div className="card mb-3" id="privacy"><h2 className="h3 mb-2">Privacy &amp; security</h2>
          <p className="sm muted">Passwords are stored hashed. We never store card numbers or security codes &mdash; only a payment-gateway token and the last four digits. Your contact details, addresses, orders and wishlist are used to fulfil your orders and are never sold. UK customers have rights under UK GDPR, including access and deletion; contact care@maisonsole.example.</p></div>

        <div className="card"><h2 className="h3 mb-2">Contact</h2><p className="sm">Email care@maisonsole.example · Phone +92 42 111 000 111 (Mon–Sat, 10am–8pm PKT) · <Link className="link" href="/track-order">Track an order</Link></p></div>
      </div></section>
    </>
  );
}
