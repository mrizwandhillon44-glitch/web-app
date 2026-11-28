"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, CreditCard, Banknote, Landmark, MapPin, Plus, Lock, Clock, ShieldCheck } from "lucide-react";
import { api, ApiError, getPromo, setPromo, backupCart } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import AddressForm, { emptyAddress, type AddressValues } from "./AddressForm";
import Summary from "./Summary";
import Countdown from "./Countdown";
import { Field, Note } from "./ui";
import { fmt } from "@/lib/money";
import type { CartView } from "@/lib/cart";

interface Addr { id: number; label: string; recipient_name: string; phone: string; line1: string; line2: string | null; city: string; province: string | null; postcode: string | null; country: "PK" | "UK"; is_default: boolean }
interface Quote { view: CartView; session: { id: string; currency: "PKR" | "GBP"; rate: number | null; expiresAt: string; relocked: boolean }; payment: { card: boolean; cod: boolean; codMax: number; codFee: number; bank: boolean; bankHours: number }; country: "PK" | "UK"; emailVerified?: boolean }

export default function CheckoutClient({ user, addresses: initial }: { user: { fullName: string; mobile: string; region: "PK" | "UK"; emailVerified: boolean }; addresses: Addr[] }) {
  const router = useRouter();
  const { toast, setCount } = useApp();
  const [addresses, setAddresses] = useState(initial);
  const [addrId, setAddrId] = useState<number | null>(initial.find((a) => a.is_default)?.id ?? initial[0]?.id ?? null);
  const [adding, setAdding] = useState(initial.length === 0);
  const [method, setMethod] = useState<"card" | "cod" | "bank_transfer">("card");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<{ msg: string; code?: string } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [card, setCard] = useState({ number: "", name: "", expiry: "", cvc: "" });
  const [cardErr, setCardErr] = useState<Record<string, string>>({});
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrErr, setAddrErr] = useState<Record<string, string>>({});
  const [verifyMsg, setVerifyMsg] = useState<{ text: string; link?: string } | null>(null);
  const [verified, setVerified] = useState(user.emailVerified);
  const sessionId = useRef<string | undefined>(undefined);
  const [relockedNote, setRelockedNote] = useState(false);
  const promo = typeof window === "undefined" ? "" : getPromo();

  const requote = useCallback(async (opts?: { silent?: boolean }) => {
    if (!addrId) { setLoading(false); return; }
    if (!opts?.silent) setLoading(true);
    try {
      const q = await api<Quote>("/api/checkout/quote", { body: { addressId: addrId, paymentMethod: method, promo: getPromo(), sessionId: sessionId.current } });
      sessionId.current = q.session.id;
      if (q.session.relocked) setRelockedNote(true);
      if (!q.payment.cod && method === "cod") setMethod("card");
      if (q.country === "UK" && method !== "card") setMethod("card");
      setQuote(q); setErr(null);
      if (q.emailVerified) setVerified(true);
      if (q.view.promo?.error) { setPromo(""); toast(`Promo removed: ${q.view.promo.error}`, "err"); }
      backupCart(q.view.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, priceSeenPkr: l.salePkr ?? l.pricePkr })));
    } catch (e) {
      setQuote(null);
      setErr({ msg: e instanceof ApiError ? e.message : "Could not price your order", code: e instanceof ApiError ? e.code : undefined });
    }
    setLoading(false);
  }, [addrId, method, toast]);

  useEffect(() => { void requote(); }, [requote]);

  const saveAddress = async (v: AddressValues) => {
    setAddrBusy(true); setAddrErr({});
    try {
      const r = await api<{ id: number }>("/api/account/addresses", { body: v });
      const fresh = await api<{ addresses: Addr[] }>("/api/account/addresses");
      setAddresses(fresh.addresses); setAddrId(r.id); setAdding(false); sessionId.current = undefined;
    } catch (e) { if (e instanceof ApiError) { setAddrErr(e.fields ?? {}); toast(e.message, "err"); } }
    setAddrBusy(false);
  };

  const place = async () => {
    if (!quote || !addrId) return;
    setErr(null); setCardErr({});
    let token: string | undefined;
    if (method === "card") {
      const [mm, yy] = card.expiry.split("/").map((x) => parseInt(x.trim(), 10));
      const f: Record<string, string> = {};
      if (!card.name.trim()) f.name = "Enter the name on the card";
      if (!/^\d{13,19}$/.test(card.number.replace(/\s/g, ""))) f.number = "Enter a valid card number";
      if (!mm || !yy || mm < 1 || mm > 12) f.expiry = "Enter the expiry as MM/YY";
      if (!/^\d{3,4}$/.test(card.cvc)) f.cvc = "Enter the 3 or 4 digit security code";
      if (Object.keys(f).length) { setCardErr(f); return; }
      setPlacing(true);
      try { token = (await api<{ token: string }>("/api/payments/tokenise", { body: { number: card.number, name: card.name, expMonth: mm, expYear: yy, cvc: card.cvc } })).token; }
      catch (e) { setPlacing(false); if (e instanceof ApiError) { setCardErr(e.fields ?? {}); setErr({ msg: e.message }); } return; }
    }
    setPlacing(true);
    try {
      const r = await api<{ orderNo: string }>("/api/checkout/place", { body: { sessionId: quote.session.id, addressId: addrId, paymentMethod: method, cardToken: token, promo: getPromo() } });
      setCard({ number: "", name: "", expiry: "", cvc: "" });
      setPromo(""); setCount(0); backupCart([]);
      router.push(`/order-confirmation/${r.orderNo}`);
    } catch (e) {
      setPlacing(false);
      if (e instanceof ApiError) {
        setErr({ msg: e.message, code: e.code });
        if (["CART_CHANGED", "OUT_OF_STOCK", "RATE_EXPIRED", "PROMO_INVALID", "SESSION_EXPIRED"].includes(e.code ?? "")) { sessionId.current = e.code === "RATE_EXPIRED" ? undefined : sessionId.current; void requote({ silent: true }); }
        if (e.code === "CARD_TOKEN" || e.code === "CARD_DECLINED") setCard((c) => ({ ...c, number: "", cvc: "" }));
      } else setErr({ msg: "Something went wrong. Your bag has been kept." });
    }
  };

  const [verifying, setVerifying] = useState(false);
  /** Sends a fresh link. In demo mode (no email provider) the API returns the link, so we can verify right here without leaving checkout. */
  const resend = async () => {
    setVerifying(true);
    try {
      const r = await api<{ message: string; devLink?: string }>("/api/auth/resend", { body: {} });
      const token = r.devLink ? new URL(r.devLink, window.location.origin).searchParams.get("token") : null;
      if (token) {
        await api("/api/auth/verify", { body: { token } });
        setVerified(true); setVerifyMsg(null); toast("Email verified — you can pay now.", "ok");
        void requote({ silent: true });
      } else setVerifyMsg({ text: r.message });
    } catch (e) { toast(e instanceof ApiError ? e.message : "Could not send the verification email", "err"); }
    setVerifying(false);
  };

  const selected = addresses.find((a) => a.id === addrId);
  const v = quote?.view; const p = v?.pricing; const cur = p?.currency;
  const emptyCart = !!v && v.lines.length === 0;
  const blocked = !verified || !quote || !p?.limits.ok || !!v?.fxError || emptyCart || placing;
  const fmtCardNo = (s: string) => s.replace(/\D/g, "").slice(0, 19).replace(/(.{4})/g, "$1 ").trim();

  return (
    <>
      <div className="row between wrap mb-3"><h1 className="h1">Checkout</h1>
        <ol className="steps" aria-label="Checkout progress"><li className="done"><b>✓</b> Bag</li><li className="bar" aria-hidden="true" /><li className="on"><b>2</b> Checkout</li><li className="bar" aria-hidden="true" /><li><b>3</b> Confirmation</li></ol></div>

      {!verified && <div className="mb-3"><Note kind="warn" icon={<AlertTriangle size={18} />}>
        <strong>Verify your email to place your first order.</strong> We sent you a link when you registered.{" "}
        <button type="button" className="link" onClick={resend} disabled={verifying}>{verifying ? "Working…" : "Verify now"}</button>
        {verifyMsg && <div className="mt-1 sm">{verifyMsg.text}</div>}</Note></div>}
      {err && <div className="mb-3" role="alert"><Note kind="danger" icon={<AlertTriangle size={18} />}>{err.msg} {err.code === "FX_UNAVAILABLE" && <Link className="link" href="/cart">Back to bag</Link>}</Note></div>}
      {relockedNote && <div className="mb-3"><Note kind="info">Your price lock expired, so we refreshed the exchange rate and locked it again for 30 minutes. Please check your new total.</Note></div>}
      {v && v.notices.length > 0 && <div className="col mb-3">{v.notices.map((n, i) => <Note key={i} kind="warn">{n}</Note>)}</div>}

      {emptyCart ? <Note kind="info">Your bag is empty. <Link href="/shop" className="link">Continue shopping</Link></Note> : (
        <div className="split">
          <div className="col" style={{ gap: "1.25rem" }}>
            <section className="card" aria-labelledby="h-addr">
              <div className="card-head"><h2 id="h-addr"><MapPin size={16} style={{ display: "inline", verticalAlign: "-2px" }} /> 1. Delivery address</h2>{!adding && addresses.length < 5 && <button className="btn btn-soft btn-sm" onClick={() => setAdding(true)}><Plus size={14} /> New address</button>}</div>
              {adding ? <AddressForm idp="co" initial={emptyAddress(user.region, user.fullName, user.mobile)} onSubmit={saveAddress} onCancel={addresses.length ? () => setAdding(false) : undefined} busy={addrBusy} serverErrors={addrErr} submitLabel="Save and use this address" />
                : <div className="col" role="radiogroup" aria-label="Delivery address">
                  {addresses.map((a) => (
                    <label key={a.id} className={`radio-card${addrId === a.id ? " on" : ""}`}>
                      <input type="radio" name="addr" checked={addrId === a.id} onChange={() => { setAddrId(a.id); sessionId.current = undefined; }} />
                      <span><strong>{a.label}</strong>{a.is_default && <span className="badge soft" style={{ marginLeft: 6 }}>Default</span>}<br /><span className="sm">{a.recipient_name} · {a.phone}</span><br /><span className="sm muted">{[a.line1, a.line2, a.city, a.province, a.postcode].filter(Boolean).join(", ")} · {a.country === "UK" ? "United Kingdom" : "Pakistan"}</span></span>
                    </label>))}
                </div>}
              {selected && !adding && <p className="xs muted mt-2">Currency follows the delivery country: <strong>{selected.country === "UK" ? "pounds sterling (£)" : "Pakistani rupees (Rs)"}</strong>.</p>}
            </section>

            <section className="card" aria-labelledby="h-pay">
              <div className="card-head"><h2 id="h-pay"><CreditCard size={16} style={{ display: "inline", verticalAlign: "-2px" }} /> 2. Payment</h2></div>
              <div className="col" role="radiogroup" aria-label="Payment method">
                <label className={`radio-card${method === "card" ? " on" : ""}`}><input type="radio" name="pay" checked={method === "card"} onChange={() => setMethod("card")} /><span><strong>Debit / credit card</strong><br /><span className="sm muted">Visa, Mastercard · pay securely now (sandbox gateway)</span></span><CreditCard size={20} style={{ marginLeft: "auto" }} aria-hidden="true" /></label>
                <label className={`radio-card${method === "cod" ? " on" : ""}${quote && !quote.payment.cod ? " off" : ""}`}><input type="radio" name="pay" checked={method === "cod"} disabled={!quote?.payment.cod} onChange={() => setMethod("cod")} /><span><strong>Cash on delivery</strong><br /><span className="sm muted">{selected?.country === "UK" ? "Not available for UK delivery" : `Pakistan only · orders up to ${fmt(quote?.payment.codMax ?? 50000, "PKR")} · Rs ${(quote?.payment.codFee ?? 100).toFixed(2)} fee`}</span></span><Banknote size={20} style={{ marginLeft: "auto" }} aria-hidden="true" /></label>
                <label className={`radio-card${method === "bank_transfer" ? " on" : ""}${quote && !quote.payment.bank ? " off" : ""}`}><input type="radio" name="pay" checked={method === "bank_transfer"} disabled={!quote?.payment.bank} onChange={() => setMethod("bank_transfer")} /><span><strong>Bank transfer</strong><br /><span className="sm muted">{selected?.country === "UK" ? "Not available for UK delivery" : `Pakistan only · pay within ${quote?.payment.bankHours ?? 48} hours or the order is cancelled`}</span></span><Landmark size={20} style={{ marginLeft: "auto" }} aria-hidden="true" /></label>
              </div>
              {method === "card" && (
                <div className="form-grid two mt-3">
                  <div className="span-2"><Field id="cc-name" label="Name on card" error={cardErr.name}><input id="cc-name" className="input" autoComplete="cc-name" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} /></Field></div>
                  <div className="span-2"><Field id="cc-num" label="Card number" error={cardErr.number} hint="Sandbox test card: 4242 4242 4242 4242 (4000 0000 0000 0002 is declined)"><input id="cc-num" className="input mono" inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" value={card.number} onChange={(e) => setCard({ ...card, number: fmtCardNo(e.target.value) })} /></Field></div>
                  <Field id="cc-exp" label="Expiry (MM/YY)" error={cardErr.expiry}><input id="cc-exp" className="input" inputMode="numeric" autoComplete="cc-exp" placeholder="12/30" maxLength={5} value={card.expiry} onChange={(e) => { let x = e.target.value.replace(/[^\d]/g, "").slice(0, 4); if (x.length > 2) x = x.slice(0, 2) + "/" + x.slice(2); setCard({ ...card, expiry: x }); }} /></Field>
                  <Field id="cc-cvc" label="Security code" error={cardErr.cvc}><input id="cc-cvc" className="input" inputMode="numeric" autoComplete="cc-csc" maxLength={4} type="password" value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, "") })} /></Field>
                  <p className="xs muted span-2"><Lock size={12} style={{ display: "inline" }} /> We never store your card number or security code — only a gateway token and the last four digits.</p>
                </div>)}
              {method === "bank_transfer" && <div className="mt-3"><Note kind="info" icon={<Landmark size={17} />}>After you place the order we show the bank details. A team member also phones you to confirm it. If payment is not received within {quote?.payment.bankHours ?? 48} hours the order is cancelled automatically.</Note></div>}
              {method === "cod" && <div className="mt-3"><Note kind="info" icon={<Banknote size={17} />}>Pay the courier in cash when your parcel arrives. A team member phones you to confirm the order first.</Note></div>}
            </section>
          </div>

          <aside className="summary sticky" aria-label="Order summary" aria-busy={loading}>
            <h2 className="h3 mb-2">Order summary</h2>
            {loading && !p ? <div className="skel" style={{ height: 220 }} /> : p && v ? (
              <>
                <ul style={{ listStyle: "none", padding: 0, margin: "0 0 1rem" }}>{v.lines.map((l) => <li key={l.variantId} className="sum-row sm"><span>{l.qty} × {l.name}<br /><span className="xs muted">{[l.size, l.colour].filter(Boolean).join(" · ")}</span></span><span className="v">{fmt(l.lineTotal, p.currency)}</span></li>)}</ul>
                <Summary p={p} />
                {quote?.session.currency === "GBP" && <div className="note info mt-2 xs"><Clock size={15} /><div>Exchange rate £1 = Rs {quote.session.rate?.toFixed(2)} (incl. 2% margin) is locked for <Countdown deadline={quote.session.expiresAt} precise onExpire={() => requote({ silent: true })} />.</div></div>}
                {!p.limits.ok && p.limits.message && <div className="mt-2"><Note kind="warn">{p.limits.message} <Link className="link" href="/cart">Edit bag</Link></Note></div>}
                <button className="btn btn-accent btn-lg btn-block mt-3" disabled={blocked || !addrId} onClick={place}>{placing ? <span className="spinner" /> : <Lock size={16} />} {method === "cod" ? "Place order" : method === "bank_transfer" ? "Place order" : `Pay ${fmt(p.total, cur!)}`}</button>
                {(blocked && !placing) && <p className="xs mt-2 center-text" role="status" style={{ color: "var(--warn, #8a5a00)" }}>{!verified ? "Verify your email above to enable payment." : v?.fxError ? "UK checkout is paused until the exchange rate refreshes." : !p?.limits.ok ? "Your order is outside the allowed limits — edit your bag." : ""}</p>}
                <p className="xs muted mt-2 center-text"><ShieldCheck size={12} style={{ display: "inline" }} /> By ordering you agree that we may contact you to confirm your order before processing.</p>
              </>) : <p className="muted sm">Choose a delivery address to see your total.</p>}
          </aside>
        </div>)}
    </>
  );
}
