"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";

interface V { id: number; sku: string; name: string; label: string; available: number; onHand: number }
const find = (vs: V[], sku: string) => vs.find((v) => v.sku.toLowerCase() === sku.trim().toLowerCase());

export default function StockTools({ variants, role }: { variants: V[]; role: string }) {
  const router = useRouter(); const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null); const [errs, setErrs] = useState<Record<string, Record<string, string>>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [rc, setRc] = useState({ sku: "", qty: "", ref: "" }); const [pos, setPos] = useState({ sku: "", qty: "1", store: "Lahore Mall" }); const [adj, setAdj] = useState({ sku: "", delta: "", reason: "" });
  const run = async (key: string, body: Record<string, unknown>, ok: string, reset: () => void) => {
    setBusy(key); setErrs((e) => ({ ...e, [key]: {} })); setMsg((m) => ({ ...m, [key]: "" }));
    try { await api("/api/staff/inventory", { body }); toast(ok, "ok"); reset(); router.refresh(); }
    catch (e) { if (e instanceof ApiError) { setErrs((x) => ({ ...x, [key]: e.fields ?? {} })); setMsg((m) => ({ ...m, [key]: e.message })); } }
    setBusy(null);
  };
  const need = (sku: string, key: string) => { const v = find(variants, sku); if (!v) { setErrs((e) => ({ ...e, [key]: { sku: "Pick a SKU from the list" } })); return null; } return v; };
  return (
    <>
      <datalist id="skus">{variants.map((v) => <option key={v.id} value={v.sku}>{v.name} — {v.label}</option>)}</datalist>
      <div className="grid g-auto-lg">
        <form className="panel" onSubmit={(e) => { e.preventDefault(); const v = need(rc.sku, "rc"); if (v) run("rc", { action: "receive", lines: [{ variantId: v.id, qty: Number(rc.qty) }], reference: rc.ref }, "Supplier delivery received", () => setRc({ sku: "", qty: "", ref: "" })); }} noValidate>
          <h2 className="h4 mb-1">Receive supplier delivery</h2><p className="xs muted mb-2">Adds to stock on hand.</p>{msg.rc && <div className="mb-2"><Note kind="danger">{msg.rc}</Note></div>}
          <div className="col"><Field id="rc-sku" label="SKU" error={errs.rc?.sku}><input id="rc-sku" className="input mono" list="skus" value={rc.sku} onChange={(e) => setRc({ ...rc, sku: e.target.value })} /></Field>
            <Field id="rc-qty" label="Quantity received"><input id="rc-qty" className="input" inputMode="numeric" value={rc.qty} onChange={(e) => setRc({ ...rc, qty: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field id="rc-ref" label="Delivery note / PO number"><input id="rc-ref" className="input" value={rc.ref} onChange={(e) => setRc({ ...rc, ref: e.target.value })} /></Field>
            <button className="btn btn-dark" disabled={busy === "rc"}>{busy === "rc" && <span className="spinner" />} Receive stock</button></div></form>

        <form className="panel" onSubmit={(e) => { e.preventDefault(); const v = need(pos.sku, "pos"); if (v) run("pos", { action: "pos", variantId: v.id, qty: Number(pos.qty), store: pos.store }, "In-store sale recorded", () => setPos({ ...pos, sku: "", qty: "1" })); }} noValidate>
          <h2 className="h4 mb-1">Record an in-store sale (POS)</h2><p className="xs muted mb-2">Tills normally post sales to <span className="mono">/api/pos/sale</span>. This form simulates a till.</p>{msg.pos && <div className="mb-2"><Note kind="danger">{msg.pos}</Note></div>}
          <div className="col"><Field id="pos-sku" label="SKU" error={errs.pos?.sku}><input id="pos-sku" className="input mono" list="skus" value={pos.sku} onChange={(e) => setPos({ ...pos, sku: e.target.value })} /></Field>
            <Field id="pos-qty" label="Quantity sold"><input id="pos-qty" className="input" inputMode="numeric" value={pos.qty} onChange={(e) => setPos({ ...pos, qty: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field id="pos-store" label="Store"><select id="pos-store" className="input select" value={pos.store} onChange={(e) => setPos({ ...pos, store: e.target.value })}>{["Lahore Mall", "Karachi Clifton", "Islamabad F-7", "Manchester Arndale"].map((s) => <option key={s}>{s}</option>)}</select></Field>
            <button className="btn btn-dark" disabled={busy === "pos"}>{busy === "pos" && <span className="spinner" />} Record sale</button></div></form>

        {role === "admin" ? (
          <form className="panel" onSubmit={(e) => { e.preventDefault(); const v = need(adj.sku, "adj"); if (v) run("adj", { action: "adjust", variantId: v.id, delta: Number(adj.delta), reason: adj.reason }, "Stock adjusted", () => setAdj({ sku: "", delta: "", reason: "" })); }} noValidate>
            <h2 className="h4 mb-1">Manual adjustment</h2><p className="xs muted mb-2">For damage, loss or a stock count. A reason is required and recorded.</p>{msg.adj && <div className="mb-2"><Note kind="danger">{msg.adj}</Note></div>}
            <div className="col"><Field id="adj-sku" label="SKU" error={errs.adj?.sku}><input id="adj-sku" className="input mono" list="skus" value={adj.sku} onChange={(e) => setAdj({ ...adj, sku: e.target.value })} /></Field>
              <Field id="adj-d" label="Change (+ or −)" error={errs.adj?.delta}><input id="adj-d" className="input" inputMode="numeric" value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: e.target.value.replace(/[^\d-]/g, "") })} placeholder="-2" /></Field>
              <Field id="adj-r" label="Reason" error={errs.adj?.reason}><input id="adj-r" className="input" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="Damaged in storage" /></Field>
              <button className="btn btn-dark" disabled={busy === "adj"}>{busy === "adj" && <span className="spinner" />} Apply adjustment</button></div></form>
        ) : <div className="panel"><h2 className="h4 mb-1">Manual adjustment</h2><p className="muted sm">Only administrators can make manual stock adjustments.</p></div>}
      </div>
    </>
  );
}
