import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, Phone, Mail, Landmark } from "lucide-react";
import { pageUser } from "@/lib/auth";
import { getOrderFull } from "@/lib/orders";
import { fmt, countryName, type Currency } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { PAYMENT_LABEL } from "@/lib/orderFlow";
import Countdown from "@/components/Countdown";
import { Note } from "@/components/ui";
import { getRules } from "@/lib/rules";
export const metadata: Metadata = { title: "Order received" };

export default async function Confirmation({ params }: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await params;
  const user = await pageUser(`/order-confirmation/${orderNo}`);
  const o = await getOrderFull(orderNo, { userId: user.id });
  if (!o) notFound();
  const rules = await getRules();
  const c = o.currency as Currency;
  const a = o.address;
  return (
    <section className="section"><div className="container" style={{ maxWidth: 860 }}>
      <div className="center-text mb-4">
        <CheckCircle2 size={56} color="var(--ok)" style={{ margin: "0 auto" }} aria-hidden="true" />
        <h1 className="h1 mt-2">Thank you, {user.fullName.split(" ")[0]} — we have your order</h1>
        <p className="muted mt-1">Order number <strong className="mono" style={{ color: "var(--ink)" }}>{o.order_no}</strong></p>
      </div>
      <div className="note accent mb-3"><Phone size={18} /><div><strong>Order received – we will contact you to confirm.</strong> Your items are reserved. A member of our team will contact you
        {o.status === "awaiting_confirmation" && <> within <Countdown deadline={o.confirm_deadline} prefix="" /> ({o.payment_method === "bank_transfer" ? rules.bankTransferHours : rules.confirmHours}h window)</>}
        {o.payment_method !== "card" ? " by phone" : " by phone, email or SMS"} to confirm. We cannot process the order until it is confirmed; unconfirmed orders are cancelled automatically and any payment refunded.</div></div>
      <p className="sm muted mb-3"><Mail size={14} style={{ display: "inline", verticalAlign: "-2px" }} /> An acknowledgement was sent to {o.contact_email} and by SMS to {o.contact_phone}.</p>
      {o.payment_method === "bank_transfer" && <div className="mb-3"><Note kind="warn" icon={<Landmark size={18} />}><strong>Bank transfer details</strong> — send {fmt(o.total, c)} to Maison Sole (Pvt) Ltd, IBAN PK00 METR 0000 0000 1234 5678, reference {o.order_no}. Payment must arrive by <strong>{fmtDate(o.payment_due_at)}</strong> or the order is cancelled.</Note></div>}

      <div className="card mb-3">
        <div className="card-head"><h2>Receipt</h2><span className="xs muted">Placed {fmtDate(o.placed_at)}</span></div>
        <div className="table-wrap"><table className="tbl" style={{ minWidth: 440 }}><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">Total</th></tr></thead>
          <tbody>{o.items.map((i: any) => <tr key={i.id}><td><strong>{i.name}</strong><br /><span className="xs muted">{[i.size, i.colour].filter(Boolean).join(" · ")} · {i.sku}{i.is_sale ? " · Sale" : ""}</span></td><td className="num">{i.qty}</td><td className="num">{fmt(i.unit_price, c)}</td><td className="num">{fmt(i.line_total, c)}</td></tr>)}</tbody></table></div>
        <div className="mt-2" style={{ maxWidth: 380, marginLeft: "auto" }}>
          <div className="sum-row"><span>Goods</span><span className="v">{fmt(Number(o.goods_total) + Number(o.bundle_discount) + Number(o.loyalty_discount) + Number(o.promo_discount), c)}</span></div>
          {o.bundle_discount > 0 && <div className="sum-row disc"><span>Bundle offer</span><span className="v">−{fmt(o.bundle_discount, c)}</span></div>}
          {o.loyalty_discount > 0 && <div className="sum-row disc"><span>{o.loyalty_tier} loyalty ({o.loyalty_pct}%)</span><span className="v">−{fmt(o.loyalty_discount, c)}</span></div>}
          {o.promo_discount > 0 && <div className="sum-row disc"><span>Promo {o.promo_code}</span><span className="v">−{fmt(o.promo_discount, c)}</span></div>}
          <div className="sum-row"><span>Delivery</span><span className="v">{o.delivery_fee > 0 ? fmt(o.delivery_fee, c) : "Free"}</span></div>
          {o.cod_fee > 0 && <div className="sum-row"><span>Cash on delivery fee</span><span className="v">{fmt(o.cod_fee, c)}</span></div>}
          <div className="sum-row total"><span>Total</span><span className="v">{fmt(o.total, c)}</span></div>
          <div className="sum-row sub"><span>{o.country === "UK" ? "VAT" : "Sales tax"} included ({o.tax_rate}%)</span><span className="v">{fmt(o.tax_amount, c)}</span></div>
          {o.pkr_per_gbp && <div className="sum-row sub"><span>Exchange rate used</span><span className="v">£1 = Rs {Number(o.pkr_per_gbp).toFixed(2)}</span></div>}
        </div>
      </div>
      <div className="grid g-sm-2 mb-3">
        <div className="card"><h3 className="h4 mb-1">Delivering to</h3><p className="sm">{a.recipientName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}{a.province ? `, ${a.province}` : ""} {a.postcode}<br />{countryName(a.country)}<br />{a.phone}</p></div>
        <div className="card"><h3 className="h4 mb-1">Payment</h3><p className="sm">{PAYMENT_LABEL[o.payment_method]}{o.card_last4 ? ` · ${o.card_brand} •••• ${o.card_last4}` : ""}<br />Status: {o.payment_status.replace("_", " ")}</p></div>
      </div>
      <div className="card mb-3"><h3 className="h4 mb-2">What happens next</h3>
        <ol className="timeline">{["Order confirmation — our team contacts you", "Picking and packing — your items are prepared", "Dispatch — courier and tracking number sent to you", "Delivery — you can return unworn items within " + rules.returnDays + " days"].map((t, i) => <li key={i} className={`tl${i === 0 ? " now" : ""}`}><h4>{t}</h4></li>)}</ol></div>
      <div className="row wrap center"><Link href={`/track-order?no=${o.order_no}`} className="btn btn-dark">Track this order</Link><Link href="/shop" className="btn btn-soft">Continue shopping</Link></div>
    </div></section>
  );
}
void plain;
