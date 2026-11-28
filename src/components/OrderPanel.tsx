"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Phone, Printer, PackageCheck, Truck, Undo2, Ban, Landmark } from "lucide-react";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import AddressForm, { type AddressValues } from "./AddressForm";
import { canMove, type OrderStatus } from "@/lib/orderFlow";

type Any = Record<string, any>;

/** Everything a staff member can do to an order at its current stage. The server enforces the same rules (A10, A11, A13, A14). */
export default function OrderPanel({ order: o, role, rules }: { order: Any; role: string; rules: { maxContact: number; extraDelivery: number } }) {
  const router = useRouter();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; fields?: Record<string, string> } | null>(null);
  const status = o.status as OrderStatus;
  const handler = canMove(role, "confirmed"); // order handler or admin
  const warehouse = canMove(role, "picking_packing"); // warehouse or admin

  const act = async (path: string, body: Any, ok: string, after?: () => void) => {
    setBusy(true); setErr(null);
    try { await api(`/api/staff/${path}`, { body }); toast(ok, "ok"); after?.(); router.refresh(); }
    catch (e) { if (e instanceof ApiError) setErr({ msg: e.message, fields: e.fields }); else setErr({ msg: "Something went wrong" }); }
    setBusy(false);
  };
  const advance = (to: string, extra: Any = {}, ok = "Order updated") => act(`orders/${o.order_no}/advance`, { to, ...extra }, ok);

  /* contact form */
  const [method, setMethod] = useState("phone"); const [outcome, setOutcome] = useState("confirmed"); const [notes, setNotes] = useState("");
  const [amendOpen, setAmendOpen] = useState(false); const [qtys, setQtys] = useState<Record<number, number>>({}); const [addrOpen, setAddrOpen] = useState(false);
  const noReplies = (o.contacts as Any[]).filter((c) => c.outcome === "no_response").length;
  /* stage forms */
  const [courier, setCourier] = useState(""); const [tracking, setTracking] = useState(""); const [reason, setReason] = useState(""); const [cash, setCash] = useState(false);
  const [cancelReason, setCancelReason] = useState(""); const [cancelOpen, setCancelOpen] = useState(false);
  const [conds, setConds] = useState<Record<number, string>>({}); const [rejectNote, setRejectNote] = useState("");
  const f = err?.fields ?? {};
  const open = !["cancelled", "returned_to_sender", "refunded"].includes(status);
  const attempts = Number(o.delivery_attempts);

  const cancelBox = (['awaiting_confirmation', 'confirmed', 'picking_packing'].includes(status) && canMove(role, "cancelled")) && (
    cancelOpen ? (
      <div className="card card-sm mt-3"><Field id="cxr" label="Reason for cancelling" error={f.reason}><input id="cxr" className="input" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. customer called to cancel" /></Field>
        <p className="xs muted mt-1">{status === "awaiting_confirmation" ? "Reserved stock is released." : "Stock goes back on hand."}{o.payment_method === "card" && o.payment_status === "paid" ? " The card payment is refunded." : ""}</p>
        <div className="row mt-2"><button className="btn btn-danger btn-sm" disabled={busy} onClick={() => act(`orders/${o.order_no}/advance`, { to: "cancelled", reason: cancelReason }, "Order cancelled")}>Confirm cancellation</button><button className="btn btn-soft btn-sm" onClick={() => setCancelOpen(false)}>Keep order</button></div></div>
    ) : <button className="btn btn-danger-outline btn-sm mt-3" onClick={() => setCancelOpen(true)}><Ban size={14} /> Cancel order</button>
  );

  if (!open) return <div className="panel"><h2 className="h4">No further actions</h2><p className="muted sm mt-1">This order is closed ({status.replace(/_/g, " ")}).</p></div>;

  const requested = (o.returns as Any[]).filter((r) => r.status === "requested");
  const received = (o.returns as Any[]).filter((r) => r.status === "received");

  return (
    <div className="panel" style={{ borderColor: "var(--ink)" }}>
      <h2 className="h4 mb-2">Next action</h2>
      {err && <div className="mb-2" role="alert"><Note kind="danger">{err.msg}</Note></div>}

      {/* ---------- A10 confirmation ---------- */}
      {status === "awaiting_confirmation" && (handler ? (
        <>
          <p className="sm muted mb-2">Contact the customer ({o.contact_phone}) and record the outcome. {o.payment_method !== "card" ? <strong>Cash-on-delivery and bank-transfer orders must be confirmed by phone.</strong> : "Card orders can be confirmed by phone, email or SMS reply."} Attempts: {o.contacts.length} · no reply {noReplies}/{rules.maxContact}.</p>
          <div className="form-grid two">
            <Field id="cm" label="Contact method" error={f.method}><select id="cm" className="input select" value={method} onChange={(e) => setMethod(e.target.value)}><option value="phone">Phone call</option><option value="sms">SMS reply</option><option value="email">Email reply</option></select></Field>
            <Field id="co" label="Outcome" error={f.outcome}><select id="co" className="input select" value={outcome} onChange={(e) => setOutcome(e.target.value)}><option value="confirmed">Confirmed</option><option value="amended">Amended (see below)</option><option value="cancelled_by_customer">Cancelled by customer</option><option value="no_response">No response</option></select></Field>
            <div className="span-2"><Field id="cn" label="Notes" error={f.notes}><textarea id="cn" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did the customer say?" /></Field></div>
          </div>
          {outcome === "amended" && (
            <div className="card card-sm mt-2"><p className="bold sm mb-1">Amend the order</p><p className="xs muted mb-2">Quantities can only be reduced. Discounts, delivery, tax and the total are recalculated.</p>
              {o.items.map((i: Any) => <div key={i.id} className="row between wrap" style={{ padding: ".35rem 0" }}><span className="sm">{i.name} <span className="muted">({[i.size, i.colour].filter(Boolean).join(", ")})</span></span><label className="row gap-2 sm"><span className="sr-only">Quantity</span><select className="input select" style={{ width: 84, minHeight: 38 }} value={qtys[i.id] ?? i.qty} onChange={(e) => setQtys({ ...qtys, [i.id]: Number(e.target.value) })}>{Array.from({ length: i.qty + 1 }, (_, n) => n).reverse().map((n) => <option key={n} value={n}>{n === 0 ? "Remove" : n}</option>)}</select></label></div>)}
              <button type="button" className="link sm mt-1" onClick={() => setAddrOpen(!addrOpen)}>{addrOpen ? "Keep the current address" : "Change the delivery address"}</button>
              {addrOpen && <div className="mt-2"><AddressForm idp="am" lockCountry initial={{ label: "Order", recipientName: o.address.recipientName, phone: o.address.phone, line1: o.address.line1, line2: o.address.line2 ?? "", city: o.address.city, province: o.address.province ?? "", postcode: o.address.postcode ?? "", country: o.address.country, isDefault: false }} submitLabel="Save amendment & log contact" busy={busy}
                onSubmit={(v: AddressValues) => act(`orders/${o.order_no}/contact`, { method, outcome: "amended", notes, amend: { items: o.items.map((i: Any) => ({ itemId: i.id, qty: qtys[i.id] ?? i.qty })), address: v } }, "Order amended")} /></div>}
            </div>)}
          {!addrOpen && <div className="row wrap mt-3">
            <button className="btn btn-dark" disabled={busy || (outcome === "no_response" && noReplies >= rules.maxContact)} onClick={() => act(`orders/${o.order_no}/contact`, { method, outcome, notes, amend: outcome === "amended" ? { items: o.items.map((i: Any) => ({ itemId: i.id, qty: qtys[i.id] ?? i.qty })) } : undefined }, outcome === "confirmed" ? "Order confirmed — stock deducted" : "Contact attempt recorded", () => setNotes(""))}>{busy ? <span className="spinner" /> : <Phone size={16} />} Record contact attempt</button>
            {o.payment_method === "bank_transfer" && o.payment_status === "pending" && <button className="btn btn-soft" disabled={busy} onClick={() => act(`orders/${o.order_no}/payment`, {}, "Payment recorded")}><Landmark size={16} /> Mark bank transfer received</button>}</div>}
          {noReplies >= rules.maxContact && <p className="xs mt-2" style={{ color: "var(--warn)", fontWeight: 600 }}>Maximum no-response attempts reached. The order will be cancelled automatically at its deadline unless the customer calls back.</p>}
          {cancelBox}
        </>
      ) : <p className="muted sm">Waiting for an order handler to confirm this order with the customer.</p>)}

      {/* ---------- A11 stages ---------- */}
      {status === "confirmed" && (<>
        <p className="sm muted mb-2">Confirmed — stock has been deducted and the pick list is ready.</p>
        {warehouse ? <button className="btn btn-dark" disabled={busy} onClick={() => advance("picking_packing", {}, "Picking started")}><PackageCheck size={16} /> Start picking &amp; packing</button> : <p className="muted sm">Waiting for the warehouse to start picking.</p>}
        {cancelBox}</>)}

      {status === "picking_packing" && (<>
        <p className="sm muted mb-2">Tick each item against the pick list, print the invoice and packing slip, then dispatch.</p>
        <div className="col" style={{ gap: ".5rem" }}>{o.items.map((i: Any) => <label key={i.id} className={`pick-row${i.picked ? " done" : ""}`}><input type="checkbox" style={{ width: 22, height: 22, accentColor: "var(--ink)" }} checked={i.picked} disabled={!warehouse || busy} onChange={(e) => act(`orders/${o.order_no}/picked`, { itemId: i.id, picked: e.target.checked }, e.target.checked ? "Item picked" : "Item unticked")} /><span className="grow sm"><strong>{i.qty} × {i.name}</strong><br /><span className="xs muted">{i.sku} · {[i.size, i.colour].filter(Boolean).join(", ")}</span></span></label>)}</div>
        {f.picked && <p className="err mt-1" style={{ color: "var(--danger)", fontSize: ".8rem" }}>{f.picked}</p>}
        {warehouse && <>
          <div className="row wrap mt-3"><Link href={`/admin/orders/${o.order_no}/print`} target="_blank" className="btn btn-soft"><Printer size={16} /> Print invoice &amp; packing slip</Link><span className={`badge ${o.invoice_printed ? "ok" : "low"}`}>{o.invoice_printed ? "Documents printed" : "Not printed yet"}</span></div>
          <div className="form-grid two mt-3"><Field id="cour" label="Courier" error={f.courier}><input id="cour" className="input" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="TCS, Leopards, Royal Mail…" /></Field><Field id="trk" label="Tracking number" error={f.trackingNo}><input id="trk" className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} /></Field></div>
          <button className="btn btn-dark mt-3" disabled={busy} onClick={() => advance("dispatched", { courier, trackingNo: tracking }, "Order dispatched")}><Truck size={16} /> Dispatch</button></>}
        {cancelBox}</>)}

      {status === "dispatched" && (warehouse ? <><p className="sm muted mb-2">Dispatched with {o.courier} ({o.tracking_no}).</p><button className="btn btn-dark" disabled={busy} onClick={() => advance("out_for_delivery")}><Truck size={16} /> Mark out for delivery</button></> : <p className="muted sm">Waiting for dispatch staff to update the delivery.</p>)}

      {status === "out_for_delivery" && (warehouse ? (
        <div className="col" style={{ gap: "1rem" }}>
          <div><p className="bold sm mb-1">Delivered</p>{o.payment_method === "cod" && <label className="check mb-2"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} /> Cash collected: <strong>{o.currency === "GBP" ? "£" : "Rs "}{Number(o.total).toFixed(2)}</strong></label>}{f.cashCollected && <p className="err" style={{ color: "var(--danger)", fontSize: ".8rem" }}>{f.cashCollected}</p>}
            <button className="btn btn-dark" disabled={busy} onClick={() => advance("delivered", { cashCollected: cash }, "Marked delivered")}>Mark delivered</button></div>
          <div className="card card-sm"><p className="bold sm mb-1">Delivery failed</p><Field id="nd" label="Reason" error={f.reason}><input id="nd" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer not home, refused, wrong address…" /></Field><button className="btn btn-soft mt-2" disabled={busy} onClick={() => advance("not_delivered", { reason }, "Failed attempt recorded")}>Record failed attempt</button></div>
        </div>) : <p className="muted sm">Waiting for dispatch staff to record the delivery result.</p>)}

      {status === "not_delivered" && (<><p className="sm muted mb-2">Failed attempts: {attempts} of {1 + rules.extraDelivery}. Last reason: {o.not_delivered_reason}.</p>
        {warehouse ? (attempts < 1 + rules.extraDelivery
          ? <button className="btn btn-dark" disabled={busy} onClick={() => advance("out_for_delivery", {}, "Re-attempt started")}><Truck size={16} /> Re-attempt delivery</button>
          : <><Note kind="warn">All {1 + rules.extraDelivery} delivery attempts have been used.</Note><button className="btn btn-danger mt-2" disabled={busy} onClick={() => advance("returned_to_sender", {}, "Returned to sender — stock restored")}><Undo2 size={16} /> Mark returned to sender</button></>) : <p className="muted sm">Waiting for dispatch staff.</p>}</>)}

      {status === "return_requested" && requested.map((r) => (
        <div key={r.id} className="card card-sm mb-2"><p className="bold sm">Return #{r.id}: {r.reason_code}{r.reason_text ? ` — ${r.reason_text}` : ""} <span className="badge soft">{r.resolution.replace("_", " ")}</span></p>
          {warehouse && <>{r.items.map((i: Any) => <div key={i.id} className="row between wrap" style={{ padding: ".35rem 0" }}><span className="sm">{i.qty} × {i.name}</span><select aria-label={`Condition of ${i.name}`} className="input select" style={{ width: 180, minHeight: 38 }} value={conds[i.id] ?? ""} onChange={(e) => setConds({ ...conds, [i.id]: e.target.value })}><option value="">Condition…</option><option value="resellable">Resellable → back in stock</option><option value="damaged">Damaged → not restocked</option></select></div>)}
            <button className="btn btn-dark btn-sm mt-1" disabled={busy || r.items.some((i: Any) => !conds[i.id])} onClick={() => act(`returns/${r.id}`, { action: "receive", conditions: r.items.map((i: Any) => ({ returnItemId: i.id, condition: conds[i.id] })) }, "Return received")}>Record return received</button></>}
          {handler && <div className="row wrap mt-2"><input className="input" style={{ maxWidth: 260 }} aria-label="Reason for rejecting" placeholder="Reason, if rejecting" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} /><button className="btn btn-danger-outline btn-sm" disabled={busy} onClick={() => act(`returns/${r.id}`, { action: "reject", note: rejectNote }, "Return rejected")}>Reject return</button></div>}
          {!warehouse && !handler && <p className="muted sm">Waiting for the warehouse.</p>}</div>))}

      {status === "return_received" && received.map((r) => (
        <div key={r.id} className="card card-sm"><p className="sm mb-2">Return #{r.id} received ({r.items.map((i: Any) => `${i.qty}× ${i.name} [${i.condition}]`).join(", ")}). Resolution: <strong>{r.resolution.replace("_", " ")}</strong>.</p>
          {handler ? <button className="btn btn-dark" disabled={busy} onClick={() => act(`returns/${r.id}`, { action: "refund" }, "Refund processed")}>Process refund / settle</button> : <p className="muted sm">Waiting for an order handler to process the refund.</p>}</div>))}

      {status === "delivered" && <p className="sm muted">Delivered {o.delivered_at ? new Date(o.delivered_at).toLocaleDateString("en-GB") : ""}. The customer can request a return from their account within the return window.</p>}
    </div>
  );
}
