"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Note } from "./ui";
import { RETURN_REASONS } from "@/lib/orderFlow";

export function CancelOrder({ orderNo }: { orderNo: string }) {
  const router = useRouter(); const { toast } = useApp();
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await api(`/api/orders/${orderNo}/cancel`, { body: { reason } }); toast("Your order was cancelled. Any card payment will be refunded.", "ok"); router.refresh(); setOpen(false); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Could not cancel", "err"); }
    setBusy(false);
  };
  if (!open) return <button className="btn btn-danger-outline" onClick={() => setOpen(true)}>Cancel this order</button>;
  return (
    <div className="card card-sm"><p className="bold mb-1">Cancel order {orderNo}?</p><p className="sm muted mb-2">Reserved stock is released and any card payment is refunded.</p>
      <label className="label" htmlFor="cr">Reason (optional)</label>
      <select id="cr" className="input select mt-1" value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Choose…</option><option>Ordered by mistake</option><option>Found a better price</option><option>Delivery too slow</option><option>Changed my mind</option></select>
      <div className="row wrap mt-2"><button className="btn btn-danger" disabled={busy} onClick={go}>{busy && <span className="spinner" />} Yes, cancel order</button><button className="btn btn-soft" onClick={() => setOpen(false)}>Keep my order</button></div></div>
  );
}

interface Item { id: number; name: string; size: string | null; colour: string; qty: number; returnable: boolean; is_sale: boolean; returned: number }
export function ReturnForm({ orderNo, items, days }: { orderNo: string; items: Item[]; days: number }) {
  const router = useRouter(); const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [reasonCode, setReasonCode] = useState(""); const [text, setText] = useState(""); const [res, setRes] = useState<"store_credit" | "exchange">("store_credit");
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const picked = items.filter((i) => (qty[i.id] ?? 0) > 0);
  const hasSale = picked.some((i) => i.is_sale);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); const f: Record<string, string> = {};
    if (!picked.length) f.items = "Choose at least one item to return.";
    if (!reasonCode) f.reasonCode = "Choose a reason.";
    if (reasonCode === "other" && !text.trim()) f.reasonText = "Tell us a little more.";
    setErrs(f); if (Object.keys(f).length) return;
    setBusy(true);
    try { await api(`/api/orders/${orderNo}/return`, { body: { items: picked.map((i) => ({ orderItemId: i.id, qty: qty[i.id] })), reasonCode, reasonText: text, saleResolution: res } }); toast("Return requested. We will email you the next steps.", "ok"); setOpen(false); router.refresh(); }
    catch (er) { if (er instanceof ApiError) { setErrs({ ...(er.fields ?? {}), form: er.message }); } }
    setBusy(false);
  };
  if (!open) return <button className="btn btn-dark" onClick={() => setOpen(true)}>Return items</button>;
  return (
    <form className="card" onSubmit={submit} noValidate>
      <h3 className="h4 mb-1">Request a return</h3>
      <p className="sm muted mb-2">Within {days} days of delivery, unworn and in the original packaging. Full-price items are refunded to your original payment method; sale items are exchanged or refunded as store credit. Delivery is refunded only if the item is faulty or incorrect.</p>
      {errs.form && <div className="mb-2"><Note kind="danger">{errs.form}</Note></div>}
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="label mb-1">Which items?</legend>
        {items.map((i) => { const max = i.qty - i.returned; return (
          <div key={i.id} className="row between wrap" style={{ padding: ".5rem 0", borderBottom: "1px solid var(--line-2)" }}>
            <div><span className="bold sm">{i.name}</span><br /><span className="xs muted">{[i.size, i.colour].filter(Boolean).join(" · ")}{i.is_sale ? " · Sale" : ""}</span>{!i.returnable && <span className="xs" style={{ color: "var(--danger)" }}> · Cannot be returned (hygiene)</span>}</div>
            {i.returnable && max > 0 ? <label className="row gap-2 sm"><span className="sr-only">Quantity to return for {i.name}</span>Qty <select className="input select" style={{ width: 80, minHeight: 40 }} value={qty[i.id] ?? 0} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}>{Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select></label> : <span className="xs muted">{max <= 0 ? "Already returned" : ""}</span>}
          </div>); })}
        {errs.items && <p className="err mt-1" style={{ color: "var(--danger)", fontSize: ".8rem" }}>{errs.items}</p>}</fieldset>
      <div className="form-grid mt-2">
        <div className="field"><label htmlFor="rr">Reason</label><select id="rr" className="input select" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}><option value="">Choose a reason…</option>{Object.entries(RETURN_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{errs.reasonCode && <div className="err">{errs.reasonCode}</div>}</div>
        {reasonCode === "other" && <div className="field"><label htmlFor="rt">Details</label><textarea id="rt" className="input" value={text} onChange={(e) => setText(e.target.value)} />{errs.reasonText && <div className="err">{errs.reasonText}</div>}</div>}
        {hasSale && <fieldset style={{ border: 0, padding: 0 }}><legend className="label mb-1">For sale items you prefer</legend>
          <label className="check"><input type="radio" name="res" checked={res === "store_credit"} onChange={() => setRes("store_credit")} /> Store credit</label>
          <label className="check"><input type="radio" name="res" checked={res === "exchange"} onChange={() => setRes("exchange")} /> Exchange</label></fieldset>}
      </div>
      <div className="row wrap mt-3"><button className="btn btn-dark" disabled={busy}>{busy && <span className="spinner" />} Submit return request</button><button type="button" className="btn btn-soft" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}
