import Link from "next/link";
import { ArrowUpRight, Truck, RefreshCw, Banknote, ShieldCheck, Radio, Globe, Phone, ArrowRight } from "lucide-react";
import { getPriceCtx, listProducts } from "@/lib/catalogue";
import { db } from "@/lib/db";
import ProductGrid from "@/components/ProductGrid";
import { ProductImage } from "@/components/ProductImage";
import PhotoBg from "@/components/PhotoBg";
import { siteImage } from "@/lib/photos";
import { fmt } from "@/lib/money";
import { getRules } from "@/lib/rules";

export default async function Home() {
  const ctx = await getPriceCtx();
  const rules = await getRules();
  const d = await db();
  const [best, fresh, counts] = await Promise.all([
    listProducts({ sort: "best", limit: 8, inStock: true }, ctx),
    listProducts({ sort: "new", limit: 4, inStock: true }, ctx),
    d.query<any>(`select (select count(*)::int from products where status='active') styles, (select count(*)::int from variants where status='active') variants`),
  ]);
  const { styles, variants } = counts.rows[0];
  const freeFromPk = rules.delivery.PK[rules.delivery.PK.length - 1].below, freeFromUk = rules.delivery.UK[rules.delivery.UK.length - 1].below;
  const heroPhoto = siteImage("hero");
  const cats = [
    { slug: "shoes", name: "Shoes", photo: siteImage("cat-shoes"), sub: "Heels, flats, sandals, sneakers, boots, bridal", art: { sub: "heels", name: "Block Heel", colour: "#6E1E2C" } },
    { slug: "handbags", name: "Handbags", photo: siteImage("cat-handbags"), sub: "Totes, clutches, shoulder, crossbody, backpacks", art: { sub: "tote", name: "Tote", colour: "#1F2D4F" } },
    { slug: "accessories", name: "Accessories", photo: siteImage("cat-accessories"), sub: "Wallets, belts, sunglasses, scarves, jewellery", art: { sub: "sunglasses", name: "Sunglasses", colour: "#8A5A2B" } },
  ];
  return (
    <>
      <section className="hero">
        <div className="hero-art" aria-hidden="true" />
        {heroPhoto && <div className="hero-photo" aria-hidden="true"><PhotoBg src={heroPhoto} /></div>}
        <div className="container hero-in">
          <span className="pill"><span className="live-dot" aria-hidden="true" /> Live stock · same record as our stores</span>
          <h1 className="mt-3">The pair you see is <em>the pair in stock.</em></h1>
          <p className="lead">One live inventory for the shop floor and the website. No double-selling, no missed orders &mdash; your size is reserved the moment you check out and a real person confirms it with you.</p>
          <div className="row wrap mt-3">
            <Link href="/shop" className="btn btn-accent btn-lg">Shop the collection <ArrowUpRight size={18} /></Link>
            <Link href="/shop?sale=1" className="btn btn-ghost-light btn-lg">View offers</Link>
          </div>
          <div className="hero-stats">
            <div><b>{styles}</b><span>Styles online</span></div>
            <div><b>{variants}</b><span>Size &amp; colour stock records</span></div>
            <div><b>PKR / GBP</b><span>Priced for Pakistan &amp; UK</span></div>
            <div><b>{rules.confirmHours} hrs</b><span>Order confirmation window</span></div>
          </div>
        </div>
      </section>
      <div className="trust"><div className="container trust-in">
        <div className="trust-item"><Truck size={18} aria-hidden="true" /><span>Free delivery from {fmt(freeFromPk, "PKR")} / {fmt(freeFromUk, "GBP")}</span></div>
        <div className="trust-item"><RefreshCw size={18} aria-hidden="true" /><span>{rules.returnDays}-day returns on unworn items</span></div>
        <div className="trust-item"><Banknote size={18} aria-hidden="true" /><span>Cash on delivery in Pakistan</span></div>
        <div className="trust-item"><ShieldCheck size={18} aria-hidden="true" /><span>Secure card payments</span></div>
      </div></div>

      <section className="section"><div className="container">
        <div className="sec-head"><div><span className="eyebrow">Shop by category</span><h2>Find your next pair</h2><p>Every size and colour is its own variant with its own live stock record.</p></div><Link href="/shop" className="link-arrow">Browse everything <ArrowRight size={15} /></Link></div>
        <div className="cat-grid">
          {cats.map((c) => (
            <Link key={c.slug} href={`/shop?category=${c.slug}`} className="cat-tile" aria-label={`Shop ${c.name}`}>
              <div className="art"><ProductImage imageUrl={c.photo} sub={c.art.sub} name={c.art.name} colour={c.art.colour} seed={c.slug} /></div>
              <div className="cat-body"><h3>{c.name}</h3><span>{c.sub}</span></div>
            </Link>
          ))}
        </div>
      </div></section>

      <section className="section-sm"><div className="container">
        <div className="sec-head"><div><span className="eyebrow">Most wanted</span><h2>Bestsellers</h2></div><Link href="/shop?sort=best" className="link-arrow">See all <ArrowRight size={15} /></Link></div>
        <ProductGrid products={best} rail />
      </div></section>

      <section className="section-sm"><div className="container">
        <div className="bundle">
          <span className="pill" style={{ background: "rgba(174,68,37,.35)" }}>Bundle offer</span>
          <h2 className="mt-2" style={{ color: "#fff", fontSize: "clamp(1.5rem,3.4vw,2.3rem)", maxWidth: "20ch" }}>A pair of shoes. A handbag. <span style={{ color: "var(--accent-light)" }}>{rules.bundlePct}% off the bag.</span></h2>
          <p className="mt-2">Put any full-price pair of shoes and any full-price handbag in your bag and the cheaper handbag drops by {rules.bundlePct}% automatically. One bundle per order.</p>
          <div className="row wrap mt-3"><Link href="/shop?category=shoes" className="btn btn-accent">Shop shoes</Link><Link href="/shop?category=handbags" className="btn btn-ghost-light">Shop handbags</Link></div>
        </div>
      </div></section>

      <section className="section"><div className="container">
        <div className="sec-head"><div><span className="eyebrow">Just landed</span><h2>New this fortnight</h2></div><Link href="/shop?sort=new" className="link-arrow">All new arrivals <ArrowRight size={15} /></Link></div>
        <ProductGrid products={fresh} cols4 />
      </div></section>

      <section className="section bg-ink"><div className="container">
        <div className="grid g-md-2" style={{ gap: "2.5rem", alignItems: "center" }}>
          <div><span className="eyebrow">One stock record</span><h2 className="mt-2 h1" style={{ color: "#fff" }}>Why the website never sells a pair twice</h2>
            <p className="mt-2" style={{ color: "var(--on-dark-muted)" }}>Available stock is stock on hand minus stock reserved. The moment an order is placed the unit is reserved; every movement is written to a history with a time, a reason and an order number.</p>
            <Link href="/about#how-it-works" className="btn btn-ghost-light mt-3">How it works <ArrowRight size={16} /></Link></div>
          <div className="grid g-sm-2" style={{ gap: "1.5rem" }}>
            <div className="feature"><span className="ic"><Radio size={18} /></span><div><h4>Live availability</h4><p>Category and product pages read the same record the till uses.</p></div></div>
            <div className="feature"><span className="ic"><Globe size={18} /></span><div><h4>PKR &amp; GBP</h4><p>Base prices in PKR, converted with a live rate that is locked for 30 minutes at checkout.</p></div></div>
            <div className="feature"><span className="ic"><Phone size={18} /></span><div><h4>Confirmed by a person</h4><p>An order handler contacts you before anything is processed.</p></div></div>
            <div className="feature"><span className="ic"><ShieldCheck size={18} /></span><div><h4>Your data is protected</h4><p>Hashed passwords, tokenised cards &mdash; we never store card numbers.</p></div></div>
          </div>
        </div>
      </div></section>
    </>
  );
}
