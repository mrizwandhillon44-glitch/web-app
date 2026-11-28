import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { getOrderFull } from "@/lib/orders";
import { fmt, countryName, type Currency } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { PAYMENT_LABEL } from "@/lib/orderFlow";
import PrintBar from "@/components/PrintBar";
export const metadata: Metadata = { title: "Invoice & packing slip" };

export default async function Print({ params }: { params: Promise<{ orderNo: string }> }) {
  await pageStaff("/admin/orders");
  const { orderNo } = await params;
  const raw = await getOrderFull(orderNo, { staff: true });
  if (!raw) notFound();
  const o = plain(raw); const c = o.currency as Currency; const a = o.address;
  return (
    <div className="print-page">
      <PrintBar orderNo={o.order_no} />
      <section>
        <div className="row between top"><div><h1 style={{ fontSize: 22 }}>Tax invoice</h1><p>Maison Sole (Pvt) Ltd · care@maisonsole.example</p></div><div style={{ textAlign: "right" }}><strong className="mono">{o.order_no}</strong><br />Placed {fmtDate(o.placed_at)}<br />Currency: {c}</div></div>
        <hr style={{ margin: "12px 0" }} />
        <p><strong>Bill / deliver to</strong><br />{a.recipientName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}{a.province ? `, ${a.province}` : ""} {a.postcode}<br />{countryName(a.country)} · {a.phone}</p>
        <table style={{ width: "100%", margin: "14px 0", borderCollapse: "collapse" }}><thead><tr style={{ borderBottom: "2px solid #000", textAlign: "left" }}><th>Item</th><th>SKU</th><th style={{ textAlign: "right" }}>Qty</th><th style={{ textAlign: "right" }}>Unit</th><th style={{ textAlign: "right" }}>Total</th></tr></thead>
          <tbody>{o.items.map((i: any) => <tr key={i.id} style={{ borderBottom: "1px solid #ccc" }}><td style={{ padding: "6px 0" }}>{i.name}<br /><small>{[i.size, i.colour].filter(Boolean).join(", ")}</small></td><td>{i.sku}</td><td style={{ textAlign: "right" }}>{i.qty}</td><td style={{ textAlign: "right" }}>{fmt(i.unit_price, c)}</td><td style={{ textAlign: "right" }}>{fmt(i.line_total, c)}</td></tr>)}</tbody></table>
        <div style={{ marginLeft: "auto", maxWidth: 300 }}>
          {o.bundle_discount > 0 && <div className="kv"><span>Bundle discount</span><span>−{fmt(o.bundle_discount, c)}</span></div>}
          {o.loyalty_discount > 0 && <div className="kv"><span>Loyalty ({o.loyalty_tier})</span><span>−{fmt(o.loyalty_discount, c)}</span></div>}
          {o.promo_discount > 0 && <div className="kv"><span>Promo {o.promo_code}</span><span>−{fmt(o.promo_discount, c)}</span></div>}
          <div className="kv"><span>Delivery</span><span>{o.delivery_fee > 0 ? fmt(o.delivery_fee, c) : "Free"}</span></div>
          {o.cod_fee > 0 && <div className="kv"><span>Cash on delivery fee</span><span>{fmt(o.cod_fee, c)}</span></div>}
          <div className="kv" style={{ fontWeight: 700, fontSize: 15, borderTop: "2px solid #000" }}><span>Total</span><span>{fmt(o.total, c)}</span></div>
          <div className="kv"><span>{o.country === "UK" ? "VAT" : "Sales tax"} included ({o.tax_rate}%)</span><span>{fmt(o.tax_amount, c)}</span></div>
        </div>
        <p style={{ marginTop: 10 }}>Payment: {PAYMENT_LABEL[o.payment_method]} ({o.payment_status.replace("_", " ")})</p>
      </section>
      <section style={{ pageBreakBefore: "always", marginTop: 40, borderTop: "2px dashed #999", paddingTop: 20 }}>
        <h1 style={{ fontSize: 22 }}>Packing slip</h1><p><strong className="mono">{o.order_no}</strong> · {a.recipientName} · {a.city}</p>
        <table style={{ width: "100%", margin: "14px 0", borderCollapse: "collapse" }}><thead><tr style={{ borderBottom: "2px solid #000", textAlign: "left" }}><th>☐</th><th>Item</th><th>SKU</th><th>Size / colour</th><th style={{ textAlign: "right" }}>Qty</th></tr></thead>
          <tbody>{o.items.map((i: any) => <tr key={i.id} style={{ borderBottom: "1px solid #ccc" }}><td style={{ padding: "8px 0" }}>☐</td><td>{i.name}</td><td>{i.sku}</td><td>{[i.size, i.colour].filter(Boolean).join(", ")}</td><td style={{ textAlign: "right" }}><strong>{i.qty}</strong></td></tr>)}</tbody></table>
        {o.payment_method === "cod" && <p style={{ fontSize: 16, fontWeight: 700 }}>COLLECT CASH ON DELIVERY: {fmt(o.total, c)}</p>}
      </section>
    </div>
  );
}
