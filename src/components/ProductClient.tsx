"use client";
import { useEffect, useMemo, useState } from "react";
import { Heart, Minus, Plus, Ruler, ChevronDown, X, ShoppingBag } from "lucide-react";
import { useApp } from "./AppProvider";
import { ProductImage } from "./ProductImage";
import { Price } from "./ui";
import SizeGuide from "./SizeGuide";
import ProductGrid from "./ProductGrid";
import { stockInfo } from "@/lib/stockinfo";
import { fmt } from "@/lib/money";
import type { ProductDetailDTO, ProductCardDTO } from "@/lib/catalogue";

interface Rules { returnDays: number; confirmHours: number; maxQty: number; low: number; codMax: number; free: { PK: number; UK: number } }

export default function ProductClient({ p, rules }: { p: ProductDetailDTO; rules: Rules }) {
  const { addToCart, wishlist, toggleWish, user } = useApp();
  const colours = useMemo(() => { const m = new Map<string, string>(); p.variants.forEach((v) => m.set(v.colour, v.colourHex)); return [...m].map(([name, hex]) => ({ name, hex })); }, [p.variants]);
  const [live, setLive] = useState<Record<number, number>>({});
  const avail = (id: number, base: number) => live[id] ?? base;
  const firstInStock = colours.find((c) => p.variants.some((v) => v.colour === c.name && v.available > 0))?.name ?? colours[0]?.name;
  const [colour, setColour] = useState(firstInStock);
  const [size, setSize] = useState<string | null>(null);
  const [material, setMaterial] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [view, setView] = useState<0 | 1 | 2>(0);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recs, setRecs] = useState<ProductCardDTO[]>([]);
  const [tried, setTried] = useState(false);

  const ofColour = p.variants.filter((v) => v.colour === colour);
  const sizes = [...new Set(ofColour.map((v) => v.size).filter(Boolean))] as string[];
  const materials = [...new Set(ofColour.map((v) => v.material).filter(Boolean))] as string[];
  const needSize = sizes.length > 0, needMat = materials.length > 1;
  const mat = needMat ? material : materials[0] ?? null;
  const variant = ofColour.find((v) => (!needSize || v.size === size) && (!mat || v.material === mat)) ?? null;
  const ready = !!variant && (!needSize || !!size) && (!needMat || !!material);
  const vAvail = variant ? avail(variant.id, variant.available) : 0;
  const hex = colours.find((c) => c.name === colour)?.hex ?? "#888";
  const totalAvail = p.variants.reduce((a, v) => a + avail(v.id, v.available), 0);
  const isShoe = p.categorySlug === "shoes", isBelt = p.subSlug === "belts";
  const wished = wishlist.includes(p.id);

  useEffect(() => { setSize(null); setMaterial(null); setQty(1); }, [colour]);
  useEffect(() => { if (variant && qty > Math.max(1, Math.min(vAvail, rules.maxQty))) setQty(Math.max(1, Math.min(vAvail, rules.maxQty))); }, [vAvail]); // eslint-disable-line
  // live stock: re-check every 15 s (A12)
  useEffect(() => {
    const ids = p.variants.map((v) => v.id).join(",");
    const tick = async () => { if (document.hidden) return; try { const r = await fetch(`/api/stock?v=${ids}`, { cache: "no-store" }); if (r.ok) setLive((await r.json()).variants ?? {}); } catch { /* offline */ } };
    const t = setInterval(tick, 15000); return () => clearInterval(t);
  }, [p.variants]);
  useEffect(() => { fetch(`/api/recommendations?product=${p.id}`).then((r) => r.json()).then((d) => setRecs(d.items ?? [])).catch(() => {}); }, [p.id]);

  const add = async () => {
    setTried(true);
    if (!ready || !variant) return;
    setBusy(true);
    await addToCart(variant.id, qty, p.salePkr ?? p.pricePkr);
    setBusy(false);
  };
  const st = stockInfo(vAvail, rules.low);
  const maxBuy = Math.max(1, Math.min(vAvail, rules.maxQty));
  const hint = !ready ? (needSize && !size ? "Select a size" : needMat && !material ? "Select a material" : "") : "";

  return (
    <>
      <div className="pd">
        <div>
          <div className="gallery-main">
            <ProductImage sub={p.subSlug} name={p.name} colour={hex} seed={p.code} view={view} imageUrl={p.images[view] ?? p.imageUrl} label={`${p.name} in ${colour}`} />
            <div className="p-badges" style={{ top: "1rem", left: "1rem" }}>{p.sale != null && <span className="badge sale">Sale</span>}{p.isNew && <span className="badge new">New</span>}</div>
          </div>
          <div className="thumbs" role="group" aria-label="Product views">
            {([0, 1, 2] as const).map((v) => <button key={v} type="button" className="thumb" aria-pressed={view === v} aria-label={["Main view", "Close-up", "Styled view"][v]} onClick={() => setView(v)}><ProductImage sub={p.subSlug} name={p.name} colour={hex} seed={p.code} view={v} imageUrl={p.images[v] ?? p.imageUrl} /></button>)}
          </div>
        </div>

        <div>
          <span className="eyebrow">{p.categoryName} · {p.subName}</span>
          <h1 className="h1 mt-1">{p.name}</h1>
          <p className="xs muted mt-1">Code {p.code}</p>
          <div className="pd-price"><Price size="lg" price={p.price} sale={p.sale} currency={p.currency} />{p.sale != null && <span className="badge sale">Save {Math.round((1 - p.sale / p.price) * 100)}%</span>}</div>
          <p className="muted">{p.description}</p>
          {p.sale != null && <p className="xs muted mt-1">Sale items are not eligible for promo codes, bundle or loyalty discounts.</p>}

          <div className="mt-3">
            <div className="opt-label"><span>Colour: <span className="muted" style={{ fontWeight: 500 }}>{colour}</span></span></div>
            <div className="chips" role="group" aria-label="Colour" style={{ gap: ".6rem" }}>
              {colours.map((c) => <button key={c.name} type="button" className="sw" style={{ background: c.hex }} title={c.name} aria-label={c.name} aria-pressed={colour === c.name} onClick={() => setColour(c.name)} />)}
            </div>
          </div>

          {needMat && <div className="mt-3"><div className="opt-label"><span>Material</span></div>
            <div className="chips" role="group" aria-label="Material">{materials.map((m) => <button key={m} type="button" className="chip" aria-pressed={material === m} onClick={() => setMaterial(m)}>{m}</button>)}</div></div>}

          {needSize && <div className="mt-3">
            <div className="opt-label"><span>Size {isShoe && size && <span className="muted" style={{ fontWeight: 500 }}>· {size.replace("UK", "EU")} ≈ EU {Number(size.replace("UK ", "")) + 33}</span>}</span>
              {(isShoe || isBelt) && <button type="button" className="link-arrow" onClick={() => setGuide(true)}><Ruler size={15} /> Size guide</button>}</div>
            <div className="chips" role="group" aria-label="Size">
              {sizes.map((s) => { const v = ofColour.find((x) => x.size === s && (!mat || x.material === mat))!; const a = v ? avail(v.id, v.available) : 0;
                return <button key={s} type="button" className={`chip${a <= 0 ? " dis" : ""}`} style={{ minWidth: 56, minHeight: 44 }} aria-pressed={size === s} aria-disabled={a <= 0} disabled={a <= 0} title={a <= 0 ? "Out of stock" : a <= rules.low ? `Only ${a} left` : s} onClick={() => setSize(s)}>{s.replace("UK ", "")}{a > 0 && a <= rules.low && <span className="xs" style={{ color: size === s ? "#fff" : "var(--warn)" }}>·{a}</span>}</button>; })}
            </div>
            {tried && hint && <p className="err mt-1" role="alert" style={{ color: "var(--danger)", fontSize: ".82rem" }}>{hint} before adding to your bag.</p>}
          </div>}

          <div className="mt-3" aria-live="polite">
            {ready && variant ? (
              <><div className={`stock-line ${st.state}`}><span className="live-dot" style={{ background: st.state === "in" ? "#17693f" : st.state === "low" ? "#94520f" : "#8a8076", boxShadow: "none" }} aria-hidden="true" /> {st.label}{st.state === "in" && " · ready to ship"}</div>
                <p className="xs muted mt-1">SKU {variant.sku} · stock updates live</p></>
            ) : <div className={`stock-line ${totalAvail === 0 ? "out" : "in"}`}>{totalAvail === 0 ? "Out of stock in every size and colour" : hint || "Choose your options to see live availability"}</div>}
          </div>

          <div className="pd-sticky mt-3">
            <div className="row">
              <div className="qty" role="group" aria-label="Quantity">
                <button type="button" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}><Minus size={16} /></button>
                <output aria-live="polite">{qty}</output>
                <button type="button" aria-label="Increase quantity" disabled={!ready || qty >= maxBuy} onClick={() => setQty((q) => q + 1)}><Plus size={16} /></button>
              </div>
              <button type="button" className="btn btn-dark btn-lg grow nowrap" onClick={add} disabled={busy || (ready && vAvail <= 0) || totalAvail === 0} aria-describedby="add-hint">
                {busy ? <span className="spinner" /> : <ShoppingBag size={18} />} {ready && vAvail <= 0 ? "Out of stock" : "Add to bag"}<span className="hide-sm">&nbsp;· {fmt((p.sale ?? p.price) * qty, p.currency)}</span>
              </button>
              {(user?.role ?? "customer") === "customer" && <button type="button" className="icon-btn bordered" aria-pressed={wished} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} onClick={() => toggleWish(p.id)}><Heart size={20} fill={wished ? "var(--accent)" : "none"} color={wished ? "var(--accent)" : undefined} /></button>}
            </div>
          </div>
          <p className="xs muted mt-2" id="add-hint">Adding to your bag does not reserve stock &mdash; it is reserved when you place your order. Max {rules.maxQty} of one item per order.</p>

          <div className="mt-4">
            <details className="acc" open><summary>Details <ChevronDown size={18} /></summary><div className="acc-body"><ul className="spec">
              <li><span>Product code</span><span>{p.code}</span></li><li><span>Category</span><span>{p.categoryName} / {p.subName}</span></li>
              {p.material && <li><span>Material</span><span>{p.material}</span></li>}<li><span>Prices</span><span>Include tax</span></li></ul></div></details>
            <details className="acc"><summary>Delivery &amp; payment <ChevronDown size={18} /></summary><div className="acc-body">Free delivery from {fmt(rules.free.PK, "PKR")} (Pakistan) or {fmt(rules.free.UK, "GBP")} (UK). Pay by card anywhere; cash on delivery (orders up to {fmt(rules.codMax, "PKR")}) and bank transfer are available in Pakistan.</div></details>
            <details className="acc"><summary>Returns <ChevronDown size={18} /></summary><div className="acc-body">{p.isReturnable ? `Return unworn items in their original packaging within ${rules.returnDays} days of delivery. Sale items are exchanged or refunded as store credit.` : "For hygiene reasons this item (pierced jewellery) cannot be returned unless it arrives faulty."}</div></details>
            <details className="acc"><summary>How order confirmation works <ChevronDown size={18} /></summary><div className="acc-body">After you order, we reserve your size and a member of our team contacts you within {rules.confirmHours} hours to confirm. Processing starts only after confirmation.</div></details>
          </div>
        </div>
      </div>

      {recs.length > 0 && <div className="mt-5"><div className="sec-head"><div><span className="eyebrow">Complete the look</span><h2 className="h2">You may also like</h2></div></div><ProductGrid products={recs} rail /></div>}

      {guide && <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setGuide(false); }} role="dialog" aria-modal="true" aria-label="Size guide">
        <div className="modal"><div className="row between mb-2"><h2 className="h3">Size guide</h2><button className="icon-btn" aria-label="Close" onClick={() => setGuide(false)}><X size={20} /></button></div><SizeGuide belts={isBelt} /></div></div>}
    </>
  );
}
