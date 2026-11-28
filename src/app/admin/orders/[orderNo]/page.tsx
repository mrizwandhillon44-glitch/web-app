import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Printer } from "lucide-react";
import { pageStaff } from "@/lib/auth";
import { getOrderFull, maybeSweep } from "@/lib/orders";
import { getRules } from "@/lib/rules";
import { fmt, countryName, type Currency } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { PAYMENT_LABEL, CUSTOMER_TEXT, STATUS_LABEL, type OrderStatus } from "@/lib/orderFlow";
import { StatusTag } from "@/components/ui";
import Countdown from "@/components/Countdown";
import OrderPanel from "@/components/OrderPanel";
export const metadata: Metadata = { title: "Order" };

export default async function AdminOrder({ params }: { params: Promise<{ orderNo: string }> }) {
  const u = await pageStaff("/admin/orders");
  await maybeSweep();
  const { orderNo } = await params;
  const raw = await getOrderFull(orderNo, { staff: true });
  if (!raw) notFound();
  const o = plain(raw); const rules = await getRules(); const c = o.currency as Currency; const a = o.address;
  return (
    <>
      <div className="admin-top">
        <div><Link href="/admin/orders" className="link-arrow xs">← All orders</Link><h1 className="h1 mono mt-1">{o.order_no}</h1><p className="muted sm">Placed {fmtDate(o.placed_at)} · {o.contact_name}</p></div>
        <div className="row wrap"><StatusTag status={o.status} />{o.status === "awaiting_confirmation" && <span className="sm">Auto-cancel in <Countdown deadline={o.confirm_deadline} /></span>}
          {["picking_packing", "dispatched", "out_for_delivery", "delivered"].includes(o.status) && <Link className="btn btn-soft btn-sm" href={`/admin/orders/${o.order_no}/print`} target="_blank"><Printer size={14} /> Invoice &amp; packing slip</Link>}</div>
      </div>
      <div className="split wide">
        <div className="col" style={{ gap: "1.25rem" }}>
          <OrderPanel order={o} role={u.role} rules={{ maxContact: rules.maxContactAttempts, extraDelivery: rules.extraDeliveryAttempts }} />
          <div className="panel"><h2 className="h4 mb-2">Items</h2><div className="table-wrap"><table className="tbl"><thead><tr><th>Item</th><th>SKU</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">Line</th><th className="num">Disc.</th></tr></thead>
            <tbody>{o.items.map((i: any) => <tr key={i.id}><td><strong>{i.name}</strong><br /><span className="xs muted">{[i.size, i.colour].filter(Boolean).join(" · ")}{i.is_sale ? " · Sale" : ""}{!i.returnable ? " · No returns" : ""}</span></td><td className="mono">{i.sku}</td><td className="num">{i.qty}</td><td className="num">{fmt(i.unit_price, c)}</td><td className="num">{fmt(i.line_total, c)}</td><td className="num">{i.discount_alloc > 0 ? `−${fmt(i.discount_alloc, c)}` : "–"}</td></tr>)}</tbody></table></div></div>
          <div className="panel"><h2 className="h4 mb-2">Status history</h2><ol className="timeline">{o.history.map((h: any) => <li key={h.id} className={`tl ${h.to_status === "cancelled" ? "bad" : "done"}`}><h4>{h.from_status === h.to_status ? "Note" : STATUS_LABEL[h.to_status as OrderStatus]}</h4><div className="t">{fmtDate(h.created_at)} · {h.actor_label}</div>{h.note && <p>{h.note}</p>}</li>)}</ol></div>
          <div className="panel"><h2 className="h4 mb-2">Customer contact log (A10)</h2>{o.contacts.length === 0 ? <p className="muted sm">No contact attempts recorded yet.</p> : <div className="table-wrap"><table className="tbl" style={{ minWidth: 480 }}><thead><tr><th>When</th><th>Method</th><th>Outcome</th><th>Notes</th><th>By</th></tr></thead><tbody>{o.contacts.map((x: any) => <tr key={x.id}><td className="nowrap">{fmtDate(x.attempted_at)}</td><td>{x.method}</td><td>{x.outcome.replace(/_/g, " ")}</td><td>{x.notes ?? "–"}</td><td>{x.staff_name ?? "–"}</td></tr>)}</tbody></table></div>}</div>
          {o.returns.length > 0 && <div className="panel"><h2 className="h4 mb-2">Returns</h2>{o.returns.map((r: any) => <div key={r.id} style={{ padding: ".5rem 0", borderBottom: "1px solid var(--line-2)" }} className="sm"><strong>Return #{r.id}</strong> · {r.status} · {r.reason_code}{r.reason_text ? ` (${r.reason_text})` : ""} · {r.resolution.replace("_", " ")}{r.refund_amount != null && ` · ${fmt(r.refund_amount, c)} via ${r.refund_method}`}<br /><span className="xs muted">{r.items.map((i: any) => `${i.qty}× ${i.name}${i.condition ? ` [${i.condition}]` : ""}`).join(", ")}</span></div>)}</div>}
        </div>
        <aside className="col" style={{ gap: "1.25rem" }}>
          <div className="panel"><h2 className="h4 mb-2">Totals</h2>
            <div className="sum-row"><span>Goods (before discounts)</span><span className="v">{fmt(Number(o.goods_total) + Number(o.bundle_discount) + Number(o.loyalty_discount) + Number(o.promo_discount), c)}</span></div>
            {o.bundle_discount > 0 && <div className="sum-row disc"><span>Bundle</span><span className="v">−{fmt(o.bundle_discount, c)}</span></div>}
            {o.loyalty_discount > 0 && <div className="sum-row disc"><span>{o.loyalty_tier} {o.loyalty_pct}%</span><span className="v">−{fmt(o.loyalty_discount, c)}</span></div>}
            {o.promo_discount > 0 && <div className="sum-row disc"><span>Promo {o.promo_code}</span><span className="v">−{fmt(o.promo_discount, c)}</span></div>}
            <div className="sum-row"><span>Delivery</span><span className="v">{o.delivery_fee > 0 ? fmt(o.delivery_fee, c) : "Free"}</span></div>
            {o.cod_fee > 0 && <div className="sum-row"><span>COD fee</span><span className="v">{fmt(o.cod_fee, c)}</span></div>}
            <div className="sum-row total"><span>Total</span><span className="v">{fmt(o.total, c)}</span></div>
            <div className="sum-row sub"><span>{o.country === "UK" ? "VAT" : "Tax"} included ({o.tax_rate}%)</span><span className="v">{fmt(o.tax_amount, c)}</span></div>
            {o.pkr_per_gbp && <div className="sum-row sub"><span>Rate locked</span><span className="v">£1 = Rs {Number(o.pkr_per_gbp).toFixed(2)}</span></div>}</div>
          <div className="panel"><h2 className="h4 mb-2">Customer &amp; delivery</h2>
            <div className="kv"><span>Name</span><span>{o.contact_name}</span></div><div className="kv"><span>Phone</span><span>{o.contact_phone}</span></div><div className="kv"><span>Email</span><span>{o.contact_email}</span></div>
            <hr style={{ border: 0, borderTop: "1px dashed var(--line)", margin: ".6rem 0" }} />
            <p className="sm">{a.recipientName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}{a.province ? `, ${a.province}` : ""} {a.postcode}<br />{countryName(a.country)} · {a.phone}</p>
            {o.tracking_no && <p className="sm mt-2"><strong>{o.courier}</strong> · <span className="mono">{o.tracking_no}</span></p>}
            <p className="xs muted mt-1">Customer sees: “{CUSTOMER_TEXT[o.status as OrderStatus]}”</p></div>
          <div className="panel"><h2 className="h4 mb-2">Payment</h2><div className="kv"><span>Method</span><span>{PAYMENT_LABEL[o.payment_method]}</span></div><div className="kv"><span>Status</span><span>{o.payment_status.replace("_", " ")}</span></div>{o.card_last4 && <div className="kv"><span>Card</span><span>{o.card_brand} •••• {o.card_last4}</span></div>}{o.payment_due_at && <div className="kv"><span>Payment due</span><span>{fmtDate(o.payment_due_at)}</span></div>}
            {o.payments.length > 0 && <ul className="xs muted mt-2" style={{ paddingLeft: "1rem" }}>{o.payments.map((p: any) => <li key={p.id}>{fmtDate(p.created_at)} · {p.kind.replace("_", " ")} · {fmt(p.amount, p.currency)}</li>)}</ul>}</div>
        </aside>
      </div>
    </>
  );
}
