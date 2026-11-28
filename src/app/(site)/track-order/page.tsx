import Link from "next/link";
import type { Metadata } from "next";
import { Search, PackageSearch } from "lucide-react";
import { pageUser } from "@/lib/auth";
import { getOrderFull, listCustomerOrders, maybeSweep } from "@/lib/orders";
import { getRules } from "@/lib/rules";
import { fmt, countryName, type Currency } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { CUSTOMER_CANCELLABLE, CUSTOMER_TEXT, PAYMENT_LABEL, type OrderStatus } from "@/lib/orderFlow";
import { Crumbs, Empty, Note, StatusTag } from "@/components/ui";
import OrderTimeline from "@/components/OrderTimeline";
import { CancelOrder, ReturnForm } from "@/components/OrderActions";
import Countdown from "@/components/Countdown";
export const metadata: Metadata = { title: "Track your order" };

export default async function TrackOrder({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const { no } = await searchParams;
  const user = await pageUser(`/track-order${no ? `?no=${no}` : ""}`);
  await maybeSweep();
  const rules = await getRules();
  const orderNo = no?.trim().toUpperCase();
  const o = orderNo ? await getOrderFull(orderNo, { userId: user.id }) : null;
  const orders = o ? [] : await listCustomerOrders(user.id);
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Home" }, { href: "/account", label: "Account" }, { label: "Track order" }]} />
      <section className="section-sm"><div className="container" style={{ maxWidth: 960 }}>
        <h1 className="h1 mb-1">Track your order</h1>
        <p className="muted mb-3">Enter your order number (like MS-20261128-0001) or pick an order below. You are notified by email and SMS at every change.</p>
        <form action="/track-order" className="input-group mb-4" style={{ maxWidth: 520 }} role="search">
          <label htmlFor="no" className="sr-only">Order number</label><input id="no" name="no" className="input mono" placeholder="MS-YYYYMMDD-NNNN" defaultValue={orderNo ?? ""} />
          <button className="btn btn-dark"><Search size={16} /> Track</button>
        </form>
        {orderNo && !o && <div className="mb-3"><Note kind="warn">We could not find order <strong>{orderNo}</strong> on your account. Check the number in your confirmation email.</Note></div>}
        {o ? <OrderBody o={plain(o)} rules={rules} /> : orders.length === 0 ? <Empty icon={<PackageSearch size={48} />} title="No orders yet" action={<Link className="btn btn-dark" href="/shop">Start shopping</Link>}>When you place an order it will appear here with live tracking.</Empty> : (
          <div className="col">{orders.map((x: any) => (
            <Link key={x.id} href={`/track-order?no=${x.order_no}`} className="card card-sm row between wrap" style={{ color: "inherit" }}>
              <div><span className="bold mono">{x.order_no}</span><br /><span className="xs muted">{fmtDate(x.placed_at)} · {x.items.reduce((a: number, i: any) => a + i.qty, 0)} items</span></div>
              <div className="row gap-3"><StatusTag status={x.status} /><span className="bold">{fmt(x.total, x.currency)}</span></div></Link>))}</div>)}
      </div></section>
    </>
  );
}

function OrderBody({ o, rules }: { o: any; rules: any }) {
  const c = o.currency as Currency; const a = o.address; const status = o.status as OrderStatus;
  const returned = new Map<number, number>();
  for (const r of o.returns) if (r.status !== "rejected") for (const ri of r.items) returned.set(ri.order_item_id, (returned.get(ri.order_item_id) ?? 0) + ri.qty);
  const withinWindow = status === "delivered" && o.delivered_at && (Date.now() - new Date(o.delivered_at).getTime()) / 864e5 <= rules.returnDays;
  return (
    <div className="split">
      <div className="col" style={{ gap: "1.25rem" }}>
        <div className="card">
          <div className="card-head"><div><h2 className="mono">{o.order_no}</h2><span className="xs muted">Placed {fmtDate(o.placed_at)}</span></div><StatusTag status={status} /></div>
          <p className="lg bold mb-2">{CUSTOMER_TEXT[status]}</p>
          {status === "awaiting_confirmation" && <div className="mb-2"><Note kind="accent">Our team will contact you to confirm this order — <Countdown deadline={o.confirm_deadline} /> remaining. Nothing is processed until it is confirmed.</Note></div>}
          {o.tracking_no && <div className="mb-2"><Note kind="info">Courier <strong>{o.courier}</strong> · Tracking number <strong className="mono">{o.tracking_no}</strong></Note></div>}
          {status === "not_delivered" && <div className="mb-2"><Note kind="warn">Delivery attempt failed{o.not_delivered_reason ? `: ${o.not_delivered_reason}` : ""}. We will try again (up to {rules.extraDeliveryAttempts} further attempts).</Note></div>}
          <OrderTimeline order={o} />
        </div>
        <div className="card"><h3 className="card-head h4">Items</h3>
          {o.items.map((i: any) => <div key={i.id} className="row between top wrap" style={{ padding: ".6rem 0", borderBottom: "1px solid var(--line-2)" }}><div><span className="bold sm">{i.name}</span><br /><span className="xs muted">{[i.size, i.colour].filter(Boolean).join(" · ")} · Qty {i.qty}{i.is_sale ? " · Sale" : ""}</span></div><span className="bold sm">{fmt(i.line_total, c)}</span></div>)}
        </div>
        {o.returns.length > 0 && <div className="card"><h3 className="card-head h4">Returns</h3>{o.returns.map((r: any) => <p key={r.id} className="sm" style={{ padding: ".3rem 0" }}>Return #{r.id}: <strong>{r.status}</strong>{r.refund_amount ? ` · ${fmt(r.refund_amount, c)} (${r.refund_method})` : ""}</p>)}</div>}
      </div>
      <aside className="col" style={{ gap: "1.25rem" }}>
        <div className="summary">
          <h3 className="h4 mb-2">Totals</h3>
          {o.bundle_discount > 0 && <div className="sum-row disc"><span>Bundle</span><span className="v">−{fmt(o.bundle_discount, c)}</span></div>}
          {o.loyalty_discount > 0 && <div className="sum-row disc"><span>Loyalty</span><span className="v">−{fmt(o.loyalty_discount, c)}</span></div>}
          {o.promo_discount > 0 && <div className="sum-row disc"><span>Promo {o.promo_code}</span><span className="v">−{fmt(o.promo_discount, c)}</span></div>}
          <div className="sum-row"><span>Delivery</span><span className="v">{o.delivery_fee > 0 ? fmt(o.delivery_fee, c) : "Free"}</span></div>
          {o.cod_fee > 0 && <div className="sum-row"><span>COD fee</span><span className="v">{fmt(o.cod_fee, c)}</span></div>}
          <div className="sum-row total"><span>Total</span><span className="v">{fmt(o.total, c)}</span></div>
          <div className="sum-row sub"><span>{o.country === "UK" ? "VAT" : "Tax"} included ({o.tax_rate}%)</span><span className="v">{fmt(o.tax_amount, c)}</span></div>
          <hr className="mt-2 mb-2" style={{ border: 0, borderTop: "1px dashed var(--line)" }} />
          <p className="sm"><strong>Payment:</strong> {PAYMENT_LABEL[o.payment_method]} · {o.payment_status.replace("_", " ")}</p>
          <p className="sm mt-1"><strong>Deliver to:</strong> {a.recipientName}, {a.line1}, {a.city} {a.postcode} · {countryName(a.country)}</p>
        </div>
        {CUSTOMER_CANCELLABLE.includes(status) && <CancelOrder orderNo={o.order_no} />}
        {["picking_packing", "dispatched", "out_for_delivery"].includes(status) && <Note kind="info">This order is already being prepared, so it can no longer be cancelled online. Contact Maison Sole on +92 42 111 000 111 and we will help.</Note>}
        {withinWindow && <ReturnForm orderNo={o.order_no} days={rules.returnDays} items={o.items.map((i: any) => ({ id: i.id, name: i.name, size: i.size, colour: i.colour, qty: i.qty, returnable: i.returnable, is_sale: i.is_sale, returned: returned.get(i.id) ?? 0 }))} />}
        {status === "delivered" && !withinWindow && <p className="xs muted">The {rules.returnDays}-day return window for this order has closed.</p>}
      </aside>
    </div>
  );
}
