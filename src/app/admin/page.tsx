import Link from "next/link";
import { dashboardStats } from "@/lib/stats";
import { maybeSweep } from "@/lib/orders";
import { pageStaff } from "@/lib/auth";
import { fmt } from "@/lib/money";
import { STATUS_LABEL, type OrderStatus } from "@/lib/orderFlow";
import { Columns, HBars } from "@/components/Charts";
import Countdown from "@/components/Countdown";
import { StatusTag } from "@/components/ui";
import { plain } from "@/lib/util";

export default async function Dashboard() {
  const u = await pageStaff("/admin");
  await maybeSweep();
  const s = plain(await dashboardStats());
  const stageName: Record<string, string> = { awaiting_confirmation: "Awaiting confirmation", confirmed: "Confirmed → picking", picking_packing: "Picking / packing", dispatched: "Dispatched", out_for_delivery: "Out for delivery" };
  return (
    <>
      <div className="admin-top"><div><h1 className="h1">Dashboard</h1><p className="muted sm">Welcome back, {u.fullName.split(" ")[0]}. Sales are shown in PKR (GBP orders converted at their locked rate).</p></div><span className="live-badge"><span className="live-dot" aria-hidden="true" /> Live · alerts every 10s</span></div>

      <div className="stats mb-3">
        <div className="stat"><div className="lbl">Awaiting confirmation</div><div className="num">{s.awaiting.length}</div><div className="sub">{s.awaiting.length ? "need a call" : "all clear"}</div></div>
        <div className="stat"><div className="lbl">Sales today</div><div className="num">{fmt(s.today, "PKR")}</div><div className="sub">goods, excl. delivery</div></div>
        <div className="stat"><div className="lbl">Sales this week</div><div className="num">{fmt(s.week, "PKR")}</div><div className="sub">last 7 days</div></div>
        <div className="stat"><div className="lbl">Confirmed vs cancelled</div><div className="num">{s.confirmedPct}% / {s.cancelledPct}%</div><div className="sub">of resolved orders</div></div>
      </div>

      <div className="panel mb-3">
        <div className="card-head"><h2 className="h4">Orders awaiting confirmation</h2><Link href="/admin/orders?status=awaiting" className="link-arrow">View all</Link></div>
        {s.awaiting.length === 0 ? <p className="muted sm">No orders are waiting for confirmation.</p> : (
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Order</th><th>Customer</th><th>Payment</th><th className="num">Total</th><th>Contact attempts</th><th>Time before auto-cancel</th></tr></thead>
            <tbody>{s.awaiting.map((o: any) => <tr key={o.order_no}><td><Link href={`/admin/orders/${o.order_no}`} className="mono link">{o.order_no}</Link></td><td>{o.contact_name}</td><td>{o.payment_method.replace("_", " ")}</td><td className="num">{fmt(o.total, o.currency)}</td><td>{o.attempts} / 3</td><td><Countdown deadline={o.confirm_deadline} /></td></tr>)}</tbody></table></div>)}
      </div>

      <div className="grid g-md-2 mb-3">
        <div className="panel"><h2 className="h4 mb-2">Sales by category</h2>{s.byCategory.length ? <HBars money data={s.byCategory.map((c: any) => ({ label: c.name, value: c.sales, display: fmt(c.sales, "PKR") }))} /> : <p className="muted sm">No sales yet.</p>}</div>
        <div className="panel"><h2 className="h4 mb-2">Orders by status</h2><HBars data={s.byStatus.map((r: any) => ({ label: STATUS_LABEL[r.status as OrderStatus] ?? r.status, value: r.n }))} /></div>
      </div>

      <div className="panel mb-3"><div className="card-head"><h2 className="h4">Daily sales — last 14 days</h2><span className="xs muted">Weekly total {fmt(s.week, "PKR")}</span></div><Columns money label="Daily sales for the last 14 days" data={s.daily.map((d: any) => ({ label: d.label.slice(0, 6), value: d.sales }))} /></div>

      <div className="grid g-md-2 mb-3">
        <div className="panel"><h2 className="h4 mb-2">Top 10 best-selling products</h2>
          <div className="table-wrap"><table className="tbl" style={{ minWidth: 380 }}><thead><tr><th>#</th><th>Product</th><th className="num">Units</th><th className="num">Revenue</th></tr></thead>
            <tbody>{s.top.map((t: any, i: number) => <tr key={t.code}><td>{i + 1}</td><td>{t.name}<br /><span className="xs muted">{t.code}</span></td><td className="num">{t.units}</td><td className="num">{fmt(t.revenue, "PKR")}</td></tr>)}</tbody></table></div></div>
        <div className="panel"><div className="card-head"><h2 className="h4">Low stock ({s.lowCount})</h2><Link href="/admin/inventory?tab=reorder" className="link-arrow">Reorder report</Link></div>
          {s.low.length === 0 ? <p className="muted sm">Nothing at or below {s.threshold} units.</p> : s.low.map((v: any) => <div key={v.id} className="row between" style={{ padding: ".5rem 0", borderBottom: "1px solid var(--line-2)" }}><div className="sm"><strong>{v.name}</strong><br /><span className="xs muted">{v.sku}</span></div><span className={`badge ${v.avail === 0 ? "out" : "low"}`}>{v.avail === 0 ? "Out" : `${v.avail} left`}</span></div>)}</div>
      </div>

      <div className="panel"><h2 className="h4 mb-1">Average time in each stage</h2><p className="xs muted mb-2">From entering a stage until the next change (completed transitions only).</p>
        {s.stages.length ? <HBars data={["awaiting_confirmation", "confirmed", "picking_packing", "dispatched", "out_for_delivery"].map((k) => { const r = s.stages.find((x: any) => x.status === k); return { label: stageName[k], value: r?.hours ?? 0, display: r ? `${r.hours} h` : "–" }; })} /> : <p className="muted sm">Not enough data yet.</p>}</div>
      <span className="hidden"><StatusTag status="confirmed" /></span>
    </>
  );
}
