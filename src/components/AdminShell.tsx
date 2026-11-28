"use client";
import Logo from './Logo';
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ClipboardList, Undo2, Boxes, Tag, Percent, Settings, Users, Bug, Inbox, LogOut, Menu, X, Bell, Package } from "lucide-react";
import { useApp } from "./AppProvider";

const NAV: { section?: string; href: string; label: string; icon: React.ReactNode; roles?: string[] }[] = [
  { section: "Operations", href: "/admin", label: "Dashboard", icon: <LayoutDashboard size={17} /> },
  { href: "/admin/orders", label: "Orders", icon: <ClipboardList size={17} /> },
  { href: "/admin/returns", label: "Returns", icon: <Undo2 size={17} /> },
  { href: "/admin/inventory", label: "Inventory", icon: <Boxes size={17} /> },
  { section: "Catalogue", href: "/admin/products", label: "Products", icon: <Package size={17} />, roles: ["admin"] },
  { href: "/admin/categories", label: "Categories", icon: <Tag size={17} />, roles: ["admin"] },
  { href: "/admin/promos", label: "Promo codes", icon: <Percent size={17} />, roles: ["admin"] },
  { section: "System", href: "/admin/settings", label: "Rules & exchange rate", icon: <Settings size={17} />, roles: ["admin"] },
  { href: "/admin/users", label: "Users", icon: <Users size={17} />, roles: ["admin"] },
  { href: "/admin/logs", label: "Error logs", icon: <Bug size={17} />, roles: ["admin"] },
  { href: "/admin/outbox", label: "Notifications", icon: <Inbox size={17} /> },
];
const ROLE_LABEL: Record<string, string> = { admin: "Administrator", order_handler: "Order handler", warehouse: "Warehouse / dispatch" };

export default function AdminShell({ role, name, children }: { role: string; name: string; children: React.ReactNode }) {
  const { signOut, toast } = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [awaiting, setAwaiting] = useState<number | null>(null);
  const since = useRef<string | null>(null);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/staff/alerts${since.current ? `?since=${encodeURIComponent(since.current)}` : ""}`, { cache: "no-store" });
        if (!r.ok) return; const d = await r.json(); if (stop) return;
        setAwaiting(d.awaiting);
        const first = since.current === null; since.current = d.now;
        if (!first) for (const n of d.fresh) toast(<span><strong>{n.subject}</strong><br />{n.order_no ? <Link href={`/admin/orders/${n.order_no}`}>Open order</Link> : n.body}</span>, "info");
      } catch { /* offline */ }
    };
    void tick(); const t = setInterval(tick, 10000);
    return () => { stop = true; clearInterval(t); };
  }, [toast]);
  const items = NAV.filter((n) => !n.roles || n.roles.includes(role));
  const nav = (
    <>
      <Link href="/admin" className="brand"><Logo tagline="Staff portal" /></Link>
      <nav aria-label="Staff">
        {items.map((n) => (
          <div key={n.href}>
            {n.section && <div className="s-label">{n.section}</div>}
            <Link href={n.href} className="s-link" aria-current={n.href === "/admin" ? (path === "/admin" ? "page" : undefined) : path.startsWith(n.href) ? "page" : undefined}>{n.icon}{n.label}{n.href === "/admin/orders" && !!awaiting && <span className="badge-count" aria-label={`${awaiting} awaiting confirmation`}>{awaiting}</span>}</Link>
          </div>))}
      </nav>
      <div style={{ marginTop: "auto", paddingTop: "1.5rem" }}>
        <div className="xs" style={{ padding: "0 .8rem .6rem", color: "#c7bfb5" }}><strong style={{ color: "#fff" }}>{name}</strong><br />{ROLE_LABEL[role] ?? role}</div>
        <Link href="/" className="s-link">← View storefront</Link>
        <button className="s-link w-full" style={{ background: "none", border: 0, textAlign: "left" }} onClick={signOut}><LogOut size={17} /> Sign out</button>
      </div>
    </>
  );
  return (
    <div className="admin">
      <div className="admin-mobile-bar">
        <button className="icon-btn" style={{ color: "#fff" }} aria-label="Open staff menu" onClick={() => setOpen(true)}><Menu size={22} /></button>
        <Link href="/admin" className="brand"><Logo size={30} /></Link>
        <Link href="/admin/orders" className="icon-btn" style={{ color: "#fff" }} aria-label={`${awaiting ?? 0} orders awaiting confirmation`}><Bell size={20} />{!!awaiting && <span className="badge-count">{awaiting}</span>}</Link>
      </div>
      <aside className="side hide-md" aria-label="Staff navigation">{nav}</aside>
      <div className={`drawer-backdrop${open ? " show" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`drawer left admin-drawer${open ? " open" : ""}`} aria-hidden={!open}>
        <div className="row between mb-2"><span /><button className="icon-btn" style={{ color: "#fff" }} aria-label="Close menu" onClick={() => setOpen(false)}><X size={22} /></button></div>{nav}
      </aside>
      <div style={{ minWidth: 0 }}><main id="main" className="admin-main">{children}</main></div>
    </div>
  );
}
