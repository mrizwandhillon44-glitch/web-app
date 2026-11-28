import Link from "next/link";
import type { Metadata } from "next";
import { listStaffOrders, maybeSweep } from "@/lib/orders";
import { pageStaff } from "@/lib/auth";
import { fmt } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { StatusTag } from "@/components/ui";
import Countdown from "@/components/Countdown";
export const metadata: Metadata = { title: "Orders" };

const GROUPS: [string, string, string[] | null][] = [
  ["all", "All", null], ["awaiting", "Awaiting confirmation", ["awaiting_confirmation"]], ["processing", "Confirmed / packing", ["confirmed", "picking_packing"]],
  ["shipping", "Dispatched / delivery", ["dispatched", "out_for_delivery", "not_delivered"]], ["delivered", "Delivered", ["delivered"]],
  ["returns", "Returns", ["return_requested", "return_received", "refunded"]], ["closed", "Cancelled / returned", ["cancelled", "returned_to_sender"]],
];

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await pageStaff("/admin/orders");
  await maybeSweep();
  const sp = await searchParams;
  const group = GROUPS.find((g) => g[0] === sp.status) ?? GROUPS[0];
  let rows = plain(await listStaffOrders({ q: sp.q?.trim() || undefined, limit: 300 }));
  const counts = Object.fromEntries(GROUPS.map((g) => [g[0], g[2] ? rows.filter((r: any) => g[2]!.includes(r.status)).length : rows.length]));
  if (group[2]) rows = rows.filter((r: any) => group[2]!.includes(r.status));
  return (
    <>
      <div className="admin-top"><h1 className="h1">Orders</h1>
        <form action="/admin/orders" className="input-group" style={{ maxWidth: 360 }} role="search">{sp.status && <input type="hidden" name="status" value={sp.status} />}<label htmlFor="q" className="sr-only">Search orders</label><input id="q" name="q" className="input" placeholder="Order no., name or email" defaultValue={sp.q ?? ""} /><button className="btn btn-dark">Search</button></form></div>
      <nav className="tabs mb-3" aria-label="Order status">{GROUPS.map(([k, label]) => <Link key={k} href={`/admin/orders?status=${k}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`} aria-current={group[0] === k ? "page" : undefined}>{label} <span className="badge soft">{counts[k]}</span></Link>)}</nav>
      <div className="panel">
        {rows.length === 0 ? <p className="muted">No orders in this view.</p> : <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>Status</th><th>Payment</th><th className="num">Items</th><th className="num">Total</th><th>Deadline</th></tr></thead>
          <tbody>{rows.map((o: any) => <tr key={o.id}>
            <td><Link href={`/admin/orders/${o.order_no}`} className="mono link bold">{o.order_no}</Link></td><td className="nowrap">{fmtDate(o.placed_at)}</td><td>{o.contact_name}<br /><span className="xs muted">{o.country}</span></td>
            <td><StatusTag status={o.status} /></td><td>{o.payment_method.replace("_", " ")}<br /><span className="xs muted">{o.payment_status.replace("_", " ")}</span></td><td className="num">{o.item_count}</td><td className="num bold">{fmt(o.total, o.currency)}</td>
            <td>{o.status === "awaiting_confirmation" ? <><Countdown deadline={o.confirm_deadline} /><br /><span className="xs muted">{o.no_responses}/3 no-reply</span></> : "–"}</td></tr>)}</tbody></table></div>}
      </div>
    </>
  );
}
