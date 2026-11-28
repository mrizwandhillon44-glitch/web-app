import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Heart, MapPin, Package, User, LayoutGrid, Gift } from "lucide-react";
import { pageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRules, loyaltyFor } from "@/lib/rules";
import { spend12m } from "@/lib/cart";
import { listCustomerOrders, maybeSweep } from "@/lib/orders";
import { listAddresses, wishlistIds } from "@/lib/account";
import { getPriceCtx, listProducts } from "@/lib/catalogue";
import { fmt } from "@/lib/money";
import { fmtDate, plain } from "@/lib/util";
import { Crumbs, Empty, StatusTag } from "@/components/ui";
import ProductGrid from "@/components/ProductGrid";
import { AddressManager, ProfileForm, VerifyBanner, SignOutButton } from "@/components/AccountClient";
export const metadata: Metadata = { title: "My account" };

const TABS = [["overview", "Overview", LayoutGrid], ["orders", "Orders", Package], ["addresses", "Addresses", MapPin], ["wishlist", "Wishlist", Heart], ["profile", "Profile", User]] as const;

export default async function Account({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await pageUser("/account");
  if (user.role !== "customer") redirect("/admin");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "overview";
  await maybeSweep();
  const [rules, ctx, orders, addresses, wish] = await Promise.all([getRules(), getPriceCtx(), listCustomerOrders(user.id), listAddresses(user.id), wishlistIds(user.id)]);
  const d = await db();
  const spend = await spend12m(d, user.id, rules.fxMarginMultiplier);
  const tier = loyaltyFor(rules, spend);
  const tiers = [...rules.loyalty].sort((a, b) => a.minSpendPkr - b.minSpendPkr);
  const next = tiers.find((t) => t.minSpendPkr > spend);
  const pct = next ? Math.min(100, (spend / next.minSpendPkr) * 100) : 100;
  const wishProducts = tab === "wishlist" && wish.length ? await listProducts({ ids: wish }, ctx) : [];
  const credit = user.storeCreditPkr;
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "My account" }]} />
      <section className="section-sm"><div className="container">
        <div className="row between wrap mb-3"><div><h1 className="h1">Hello, {user.fullName.split(" ")[0]}</h1><p className="muted">{user.email} · {user.region === "UK" ? "United Kingdom (£)" : "Pakistan (Rs)"}</p></div><SignOutButton /></div>
        {!user.emailVerified && <div className="mb-3"><VerifyBanner /></div>}
        <nav aria-label="Account sections" className="tabs mb-3">{TABS.map(([k, label, Icon]) => <Link key={k} href={`/account?tab=${k}`} aria-current={tab === k ? "page" : undefined}><Icon size={15} /> {label}</Link>)}</nav>

        {tab === "overview" && <>
          <div className="stats mb-3">
            <div className="stat"><div className="lbl">Orders</div><div className="num">{orders.length}</div><div className="sub">all time</div></div>
            <div className="stat"><div className="lbl">Loyalty tier</div><div className="num">{tier.tier}</div><div className="sub">{tier.pct}% off full-price goods</div></div>
            <div className="stat"><div className="lbl">12-month spend</div><div className="num">{fmt(spend, "PKR")}</div><div className="sub">completed, non-returned orders</div></div>
            <div className="stat"><div className="lbl">Store credit</div><div className="num">{fmt(credit, "PKR")}</div><div className="sub">from sale-item returns</div></div>
          </div>
          <div className="card mb-3"><div className="row between wrap mb-1"><h2 className="h4"><Gift size={16} style={{ display: "inline", verticalAlign: "-2px" }} /> {next ? `Spend ${fmt(next.minSpendPkr - spend, "PKR")} more to reach ${next.tier} (${next.pct}% off)` : `You are at our top tier: ${tier.tier}`}</h2></div>
            <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to next loyalty tier"><i style={{ width: `${pct}%` }} /></div>
            <p className="xs muted mt-1">Tiers: {tiers.map((t) => `${t.tier} ${t.pct}%${t.minSpendPkr ? ` (from ${fmt(t.minSpendPkr, "PKR")})` : ""}`).join(" · ")}. Spend counts completed orders in the last 12 months that were not returned.</p></div>
          <div className="card"><div className="card-head"><h2>Recent orders</h2><Link href="/account?tab=orders" className="link-arrow">All orders</Link></div>
            {orders.length === 0 ? <p className="muted sm">No orders yet.</p> : orders.slice(0, 4).map((o: any) => <OrderRow key={o.id} o={o} />)}</div>
        </>}

        {tab === "orders" && (orders.length === 0 ? <Empty icon={<Package size={48} />} title="No orders yet" action={<Link href="/shop" className="btn btn-dark">Start shopping</Link>}>Your order history and tracking appear here.</Empty> : <div className="card">{orders.map((o: any) => <OrderRow key={o.id} o={o} />)}</div>)}
        {tab === "addresses" && <AddressManager initial={plain(addresses)} region={user.region} name={user.fullName} mobile={user.mobile} max={rules.maxAddresses} />}
        {tab === "wishlist" && (wishProducts.length ? <ProductGrid products={wishProducts} cols4 /> : <Empty icon={<Heart size={48} />} title="Your wishlist is empty" action={<Link href="/shop" className="btn btn-dark">Browse the shop</Link>}>Tap the heart on any product to save it here.</Empty>)}
        {tab === "profile" && <ProfileForm user={{ fullName: user.fullName, mobile: user.mobile, email: user.email, region: user.region }} />}
      </div></section>
    </>
  );
}

function OrderRow({ o }: { o: any }) {
  return (
    <Link href={`/track-order?no=${o.order_no}`} className="row between wrap" style={{ padding: ".85rem 0", borderBottom: "1px solid var(--line-2)", color: "inherit" }}>
      <div><span className="bold mono">{o.order_no}</span><br /><span className="xs muted">{fmtDate(o.placed_at)} · {o.items.reduce((a: number, i: any) => a + i.qty, 0)} item(s)</span></div>
      <div className="row gap-3"><StatusTag status={o.status} /><span className="bold">{fmt(o.total, o.currency)}</span></div>
    </Link>
  );
}
