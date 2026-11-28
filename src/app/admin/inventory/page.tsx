import Link from "next/link";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { listVariants, reorderReport, stockHistory } from "@/lib/inventory";
import { getRules } from "@/lib/rules";
import { fmtDate, plain } from "@/lib/util";
import { stockInfo } from "@/lib/stockinfo";
import StockTools from "@/components/StockTools";
export const metadata: Metadata = { title: "Inventory" };

const TABS = [["stock", "Stock levels"], ["reorder", "Reorder report"], ["history", "Stock history"], ["tools", "Receive / POS / adjust"]] as const;
export default async function Inventory({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; low?: string; v?: string }> }) {
  const u = await pageStaff("/admin/inventory");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "stock";
  const rules = await getRules();
  const variants = tab === "stock" || tab === "tools" ? plain(await listVariants({ q: sp.q?.trim() || undefined, low: sp.low === "1", limit: tab === "tools" ? 400 : 300 })) : [];
  const report = tab === "reorder" ? plain(await reorderReport()) : [];
  const history = tab === "history" ? plain(await stockHistory({ variantId: sp.v ? Number(sp.v) : undefined, limit: 150 })) : [];
  return (
    <>
      <div className="admin-top"><div><h1 className="h1">Inventory</h1><p className="muted sm">One stock record per variant, shared by the website and store tills. <em>Available = on hand − reserved.</em> Low-stock alert at {rules.lowStockThreshold} or fewer.</p></div></div>
      <nav className="tabs mb-3" aria-label="Inventory views">{TABS.map(([k, l]) => <Link key={k} href={`/admin/inventory?tab=${k}`} aria-current={tab === k ? "page" : undefined}>{l}</Link>)}</nav>

      {tab === "stock" && <div className="panel">
        <form action="/admin/inventory" className="row wrap mb-2"><input type="hidden" name="tab" value="stock" /><label className="sr-only" htmlFor="iq">Search stock</label><input id="iq" name="q" className="input" style={{ maxWidth: 300 }} placeholder="SKU, product or colour" defaultValue={sp.q ?? ""} />
          <label className="check"><input type="checkbox" name="low" value="1" defaultChecked={sp.low === "1"} /> Low stock only</label><button className="btn btn-dark btn-sm">Filter</button></form>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Variant</th><th className="num">On hand</th><th className="num">Reserved</th><th className="num">Available</th><th>Shown as</th><th /></tr></thead>
          <tbody>{variants.map((v: any) => { const s = stockInfo(v.available, rules.lowStockThreshold); return <tr key={v.id}><td><strong>{v.name}</strong><br /><span className="xs muted">{v.category} / {v.subcategory}</span></td><td className="mono">{v.sku}</td><td>{[v.size, v.colour, v.material].filter(Boolean).join(" · ")}{v.status !== "active" && <span className="badge soft" style={{ marginLeft: 6 }}>{v.status}</span>}</td>
            <td className="num">{v.stock_on_hand}</td><td className="num">{v.stock_reserved}</td><td className="num bold">{v.available}</td><td><span className={`badge ${s.state === "in" ? "ok" : s.state === "low" ? "low" : "out"}`}>{s.label}</span></td><td><Link className="link xs" href={`/admin/inventory?tab=history&v=${v.id}`}>History</Link></td></tr>; })}</tbody></table></div>
        <p className="xs muted mt-2">Showing up to 300 variants.</p></div>}

      {tab === "reorder" && <div className="panel"><div className="card-head"><h2 className="h4">Reorder report — {report.length} variant(s) at or below {rules.lowStockThreshold}</h2></div>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Variant</th><th className="num">On hand</th><th className="num">Reserved</th><th className="num">Available</th><th className="num">Suggested order</th></tr></thead>
          <tbody>{report.map((v: any) => <tr key={v.id}><td>{v.name}<br /><span className="xs muted">{v.category}</span></td><td className="mono">{v.sku}</td><td>{[v.size, v.colour].filter(Boolean).join(" · ")}</td><td className="num">{v.stock_on_hand}</td><td className="num">{v.stock_reserved}</td><td className="num bold">{v.available}</td><td className="num">{v.suggested}</td></tr>)}</tbody></table></div></div>}

      {tab === "history" && <div className="panel"><div className="card-head"><h2 className="h4">Stock history {sp.v ? "(one variant)" : "(latest 150 movements)"}</h2>{sp.v && <Link className="link-arrow" href="/admin/inventory?tab=history">Show all</Link>}</div>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>SKU</th><th>Event</th><th className="num">Δ on hand</th><th className="num">Δ reserved</th><th className="num">On hand</th><th className="num">Reserved</th><th>Reason</th><th>Order</th><th>By</th></tr></thead>
          <tbody>{history.map((m: any) => <tr key={m.id}><td className="nowrap">{fmtDate(m.created_at)}</td><td className="mono">{m.sku}</td><td>{m.event.replace(/_/g, " ")}</td><td className="num">{m.delta_on_hand || "–"}</td><td className="num">{m.delta_reserved || "–"}</td><td className="num">{m.on_hand_after}</td><td className="num">{m.reserved_after}</td><td>{m.reason ?? "–"}</td><td className="mono">{m.order_no ? <Link className="link" href={`/admin/orders/${m.order_no}`}>{m.order_no}</Link> : "–"}</td><td>{m.actor_label}</td></tr>)}</tbody></table></div></div>}

      {tab === "tools" && <StockTools role={u.role} variants={variants.map((v: any) => ({ id: v.id, sku: v.sku, name: v.name, label: [v.size, v.colour, v.material].filter(Boolean).join(" · "), available: v.available, onHand: v.stock_on_hand }))} />}
    </>
  );
}
