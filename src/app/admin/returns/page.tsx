import Link from "next/link";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmt } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { RETURN_REASONS } from "@/lib/orderFlow";
export const metadata: Metadata = { title: "Returns" };

export default async function Returns() {
  await pageStaff("/admin/returns");
  const d = await db();
  const rows = plain((await d.query<any>(
    `select r.*, o.order_no, o.currency, o.contact_name,
       (select string_agg(ri.qty || '× ' || oi.name, ', ') from return_items ri join order_items oi on oi.id = ri.order_item_id where ri.return_id = r.id) items
     from returns r join orders o on o.id = r.order_id order by (r.status in ('requested','received')) desc, r.requested_at desc limit 200`)).rows);
  return (
    <>
      <div className="admin-top"><h1 className="h1">Returns</h1><p className="muted sm">Returns are received by the warehouse and settled by order handlers from the order page.</p></div>
      <div className="panel">{rows.length === 0 ? <p className="muted">No returns yet.</p> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Return</th><th>Order</th><th>Customer</th><th>Items</th><th>Reason</th><th>Resolution</th><th>Status</th><th className="num">Refund</th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id}><td>#{r.id}<br /><span className="xs muted">{fmtDate(r.requested_at)}</span></td><td><Link className="mono link" href={`/admin/orders/${r.order_no}`}>{r.order_no}</Link></td><td>{r.contact_name}</td><td>{r.items}</td><td>{RETURN_REASONS[r.reason_code]}</td><td>{r.resolution.replace("_", " ")}</td>
          <td><span className={`badge ${r.status === "refunded" ? "ok" : r.status === "rejected" ? "danger" : "low"}`}>{r.status}</span></td><td className="num">{r.refund_amount != null ? fmt(r.refund_amount, r.currency) : "–"}</td></tr>)}</tbody></table></div>}</div>
    </>
  );
}
