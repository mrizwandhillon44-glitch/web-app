"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2, ShoppingBag, Tag, AlertTriangle, RotateCcw, Lock } from "lucide-react";
import { useApp } from "./AppProvider";
import { ProductImage } from "./ProductImage";
import Summary from "./Summary";
import ProductGrid from "./ProductGrid";
import { Empty, Note } from "./ui";
import { api, ApiError, getGuestCart, getPromo, readBackup, setGuestCart, setPromo } from "@/lib/apiClient";
import { fmt } from "@/lib/money";
import type { CartView } from "@/lib/cart";
import type { ProductCardDTO } from "@/lib/catalogue";

export default function CartClient() {
  const { user, setCount, setCartQty, toast } = useApp();
  const [view, setView] = useState<CartView | null>(null);
  const [promo, setPromoCode] = useState("");
  const [applied, setApplied] = useState("");
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [recs, setRecs] = useState<ProductCardDTO[]>([]);
  const [backup, setBackup] = useState<number>(0);

  const load = useCallback(async (code: string) => {
    try {
      let v: CartView;
      if (user) v = (await api<{ view: CartView }>(`/api/cart${code ? `?promo=${encodeURIComponent(code)}` : ""}`)).view;
      else {
        const items = getGuestCart();
        v = items.length ? (await api<{ view: CartView }>("/api/cart/price", { body: { items, promo: code } })).view : ({ lines: [], removed: [], notices: [], count: 0, promo: null, fxError: null, fxStale: false, adjusted: false, rate: null, pricing: null } as unknown as CartView);
        if (items.length && v.adjusted) setGuestCart(v.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, priceSeenPkr: l.salePkr ?? l.pricePkr })));
      }
      setView(v); setCount(v.count); setError(null);
      if (v.promo) { setPromoMsg(v.promo.error ? { ok: false, text: v.promo.error } : { ok: true, text: `${v.promo.code} applied.` }); if (v.promo.error) { setApplied(""); setPromo(""); } }
      return v;
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load your bag"); return null; }
  }, [user, setCount]);

  useEffect(() => { const c = getPromo(); setPromoCode(c); setApplied(c); void load(c).then((v) => { if (v && v.lines.length) { fetch(`/api/recommendations?product=${v.lines[0].productId}&exclude=${v.lines.map((l) => l.productId).join(",")}`).then((r) => r.json()).then((d) => setRecs(d.items ?? [])).catch(() => {}); } }); const b = readBackup(); setBackup(b?.items.length ?? 0); }, [load]);

  const change = async (variantId: number, qty: number) => {
    setBusy(variantId);
    try { await setCartQty(variantId, qty); await load(applied); } catch (e) { toast(e instanceof ApiError ? e.message : "Could not update your bag", "err"); await load(applied); }
    setBusy(null);
  };
  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = promo.trim().toUpperCase();
    if (!code) { setPromoMsg({ ok: false, text: "Enter a promo code." }); return; }
    setPromoCode(code); setApplied(code); setPromo(code); setPromoMsg(null);
    const v = await load(code);
    if (v && !v.promo) setPromoMsg({ ok: false, text: "That code could not be applied." });
  };
  const removePromo = async () => { setApplied(""); setPromoCode(""); setPromo(""); setPromoMsg(null); await load(""); };
  const restore = async () => {
    const b = readBackup(); if (!b) return;
    try { if (user) { for (const i of b.items) await api("/api/cart", { body: { op: "add", variantId: i.variantId, qty: i.qty } }).catch(() => {}); } else setGuestCart(b.items); await load(applied); setBackup(0); toast("We restored your bag from this device.", "ok"); } catch { /* ignore */ }
  };

  if (error && !view) return <Note kind="danger" icon={<AlertTriangle size={18} />}>{error} <button className="link" onClick={() => load(applied)}>Try again</button></Note>;
  if (!view) return <div className="split"><div className="col">{[1, 2].map((i) => <div key={i} className="skel" style={{ height: 130 }} />)}</div><div className="skel" style={{ height: 320 }} /></div>;
  const p = view.pricing;
  const empty = view.lines.length === 0;

  return (
    <>
      <div className="row between wrap mb-3"><h1 className="h1">Your bag</h1>
        <ol className="steps" aria-label="Checkout progress"><li className="on"><b>1</b> Bag</li><li className="bar" aria-hidden="true" /><li><b>2</b> Checkout</li><li className="bar" aria-hidden="true" /><li><b>3</b> Confirmation</li></ol></div>
      {view.notices.length > 0 && <div className="col mb-3" role="alert">{view.notices.map((n, i) => <Note key={i} kind="warn" icon={<AlertTriangle size={17} />}>{n}</Note>)}</div>}
      {view.fxError && <div className="mb-3"><Note kind="danger">{view.fxError}</Note></div>}
      {empty ? (
        <>
          <Empty icon={<ShoppingBag size={48} />} title="Your bag is empty" action={<Link href="/shop" className="btn btn-dark">Start shopping</Link>}>Items in your bag are not reserved. Add something you love &mdash; stock is checked live.</Empty>
          {backup > 0 && <div className="center-text"><button className="btn btn-soft" onClick={restore}><RotateCcw size={16} /> Restore {backup} item{backup === 1 ? "" : "s"} saved on this device</button></div>}
        </>
      ) : (
        <div className="split">
          <div>
            {view.lines.map((l) => (
              <div key={l.variantId} className="line">
                <Link href={`/product/${l.slug}`} className="line-img" aria-label={l.name}><ProductImage sub={l.subSlug} name={l.name} colour={l.colourHex} seed={l.sku} imageUrl={l.imageUrl} /></Link>
                <div style={{ minWidth: 0 }}>
                  <Link href={`/product/${l.slug}`} className="bold h4">{l.name}</Link>
                  <p className="sm muted mt-1">{[l.size, l.colour, l.material].filter(Boolean).join(" · ")}</p>
                  <p className="sm mt-1">{fmt(l.unit, p.currency)} {l.isSale && <><span className="price-was">{fmt(l.listUnit, p.currency)}</span> <span className="badge sale">Sale</span></>}</p>
                  {l.available <= 5 && <p className="xs mt-1" style={{ color: "var(--warn)", fontWeight: 600 }}>Only {l.available} left</p>}
                  <div className="row wrap mt-2">
                    <div className="qty sm" role="group" aria-label={`Quantity for ${l.name}`}>
                      <button aria-label="Decrease quantity" disabled={busy === l.variantId} onClick={() => change(l.variantId, l.qty - 1)}><Minus size={14} /></button>
                      <output>{l.qty}</output>
                      <button aria-label="Increase quantity" disabled={busy === l.variantId || l.qty >= l.maxQty} onClick={() => change(l.variantId, l.qty + 1)}><Plus size={14} /></button>
                    </div>
                    <button className="btn btn-sm btn-soft" onClick={() => change(l.variantId, 0)} aria-label={`Remove ${l.name}`}><Trash2 size={14} /> Remove</button>
                  </div>
                </div>
                <div className="line-total" style={{ gridColumn: "2 / -1" }}><span className="muted xs show-sm-only">Line total </span>{fmt(l.lineTotal, p.currency)}</div>
              </div>
            ))}
            <p className="xs muted mt-2"><Lock size={12} style={{ display: "inline", verticalAlign: "-1px" }} /> Items in your bag are not reserved until you place your order. {user ? "Your bag is saved to your account for 30 days." : "Your bag lasts for this browser session — sign in to keep it."}</p>
          </div>

          <aside className="summary sticky" aria-label="Order summary">
            <h2 className="h3 mb-2">Order summary</h2>
            <form onSubmit={applyPromo} className="mb-2" noValidate>
              <label className="label" htmlFor="promo">Promo code</label>
              <div className="input-group mt-1"><input id="promo" className="input" value={promo} onChange={(e) => setPromoCode(e.target.value)} placeholder="e.g. WELCOME10" autoCapitalize="characters" aria-describedby="promo-msg" />
                <button className="btn btn-dark">Apply</button></div>
              <div id="promo-msg" aria-live="polite" className="mt-1">{promoMsg && <p className="xs" style={{ color: promoMsg.ok ? "var(--ok)" : "var(--danger)", fontWeight: 600 }}>{promoMsg.ok ? <Tag size={12} style={{ display: "inline" }} /> : null} {promoMsg.text} {promoMsg.ok && <button type="button" className="link" onClick={removePromo}>Remove</button>}</p>}</div>
              <p className="xs muted mt-1">One code per order. Not valid on sale items.</p>
            </form>
            <Summary p={p} estimate />
            {!p.limits.ok && p.limits.message && <div className="mt-2"><Note kind="warn">{p.limits.message}</Note></div>}
            {user && user.role === "customer" ? (
              <Link href="/checkout" className={`btn btn-accent btn-lg btn-block mt-3${!p.limits.ok || view.fxError ? " disabled" : ""}`} aria-disabled={!p.limits.ok || !!view.fxError}>Proceed to checkout</Link>
            ) : user ? <p className="sm muted mt-3">Staff accounts cannot place customer orders.</p> : (
              <><Link href="/login?next=/checkout" className="btn btn-accent btn-lg btn-block mt-3">Sign in to check out</Link>
                <p className="xs muted mt-1 center-text">New here? <Link href="/register?next=/checkout" className="link">Create an account</Link>. Your bag will be kept.</p></>
            )}
            <Link href="/shop" className="btn btn-soft btn-block mt-2">Continue shopping</Link>
          </aside>
        </div>
      )}
      {recs.length > 0 && <div className="mt-5"><div className="sec-head"><div><span className="eyebrow">Goes well with</span><h2 className="h2">Complete your order</h2></div></div><ProductGrid products={recs} rail /></div>}
    </>
  );
}
