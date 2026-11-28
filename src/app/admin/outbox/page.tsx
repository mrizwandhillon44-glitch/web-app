import Link from "next/link";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, plain } from "@/lib/util";
export const metadata: Metadata = { title: "Notifications" };

export default async function Outbox({ searchParams }: { searchParams: Promise<{ a?: string }> }) {
  await pageStaff("/admin/outbox");
  const aud = (await searchParams).a === "staff" ? "staff" : "customer";
  const d = await db();
  const rows = plain((await d.query<any>(`select * from notifications where audience = $1 order by created_at desc, id desc limit 120`, [aud])).rows);
  return (
    <>
      <div className="admin-top"><div><h1 className="h1">Notifications</h1><p className="muted sm">Every email/SMS sent to customers (A10, A11) and every staff alert is recorded here. Connect an email/SMS provider in <span className="mono">src/lib/notify.ts</span> to deliver them for real.</p></div></div>
      <nav className="tabs mb-3" aria-label="Audience"><Link href="/admin/outbox" aria-current={aud === "customer" ? "page" : undefined}>Customer messages</Link><Link href="/admin/outbox?a=staff" aria-current={aud === "staff" ? "page" : undefined}>Staff alerts</Link></nav>
      <div className="panel"><div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Channel</th><th>To</th><th>Message</th><th>Order</th></tr></thead>
        <tbody>{rows.map((n: any) => <tr key={n.id}><td className="nowrap">{fmtDate(n.created_at)}</td><td><span className="badge soft">{n.channel}</span></td><td className="break">{n.recipient ?? (aud === "staff" ? "Staff" : "–")}</td><td style={{ maxWidth: 480 }}>{n.subject && <strong>{n.subject}<br /></strong>}<span className="sm break">{n.body}</span></td><td className="mono">{n.order_no ? <Link className="link" href={`/admin/orders/${n.order_no}`}>{n.order_no}</Link> : "–"}</td></tr>)}</tbody></table></div></div>
    </>
  );
}
