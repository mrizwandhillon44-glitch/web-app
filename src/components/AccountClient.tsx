"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Plus, Pencil, Trash2, AlertTriangle } from "lucide-react";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import AddressForm, { emptyAddress, type AddressValues } from "./AddressForm";
import { Field, Note } from "./ui";
import { normaliseMobile, validMobile, mobileMessage } from "@/lib/validation";

export function SignOutButton() { const { signOut } = useApp(); return <button className="btn btn-soft" onClick={signOut}><LogOut size={16} /> Sign out</button>; }

export function VerifyBanner() {
  const [m, setM] = useState<{ text: string; link?: string } | null>(null);
  return <Note kind="warn" icon={<AlertTriangle size={18} />}><strong>Please verify your email address.</strong> You need to before you can place your first order.{" "}
    <button className="link" onClick={async () => { try { const r = await api<{ message: string; devLink?: string }>("/api/auth/resend", { body: {} }); setM({ text: r.message, link: r.devLink }); } catch (e) { setM({ text: e instanceof ApiError ? e.message : "Could not send" }); } }}>Send me a new link</button>
    {m && <div className="mt-1 sm">{m.text} {m.link && <>Demo mode: <a className="link" href={m.link}>verify now</a>.</>}</div>}</Note>;
}

interface Addr { id: number; label: string; recipient_name: string; phone: string; line1: string; line2: string | null; city: string; province: string | null; postcode: string | null; country: "PK" | "UK"; is_default: boolean }
export function AddressManager({ initial, region, name, mobile, max }: { initial: Addr[]; region: "PK" | "UK"; name: string; mobile: string; max: number }) {
  const router = useRouter(); const { toast } = useApp();
  const [editing, setEditing] = useState<number | "new" | null>(null); const [busy, setBusy] = useState(false); const [errs, setErrs] = useState<Record<string, string>>({});
  const toVals = (a: Addr): AddressValues => ({ label: a.label, recipientName: a.recipient_name, phone: a.phone, line1: a.line1, line2: a.line2 ?? "", city: a.city, province: a.province ?? "", postcode: a.postcode ?? "", country: a.country, isDefault: a.is_default });
  const save = async (v: AddressValues) => {
    setBusy(true); setErrs({});
    try { await api(editing === "new" ? "/api/account/addresses" : `/api/account/addresses/${editing}`, { method: editing === "new" ? "POST" : "PUT", body: v }); toast("Address saved", "ok"); setEditing(null); router.refresh(); }
    catch (e) { if (e instanceof ApiError) { setErrs(e.fields ?? {}); toast(e.message, "err"); } }
    setBusy(false);
  };
  const del = async (id: number) => { if (!confirm("Delete this address?")) return; try { await api(`/api/account/addresses/${id}`, { method: "DELETE" }); toast("Address deleted", "ok"); router.refresh(); } catch (e) { toast(e instanceof ApiError ? e.message : "Could not delete", "err"); } };
  return (
    <div className="col">
      <div className="row between wrap"><p className="muted sm">Save up to {max} delivery addresses ({initial.length}/{max} used). Pakistan addresses need a city and province; UK addresses need a valid postcode.</p>
        {editing === null && initial.length < max && <button className="btn btn-dark btn-sm" onClick={() => setEditing("new")}><Plus size={14} /> Add address</button>}</div>
      {editing !== null && <div className="card"><h2 className="h4 mb-2">{editing === "new" ? "New address" : "Edit address"}</h2>
        <AddressForm idp="ac" initial={editing === "new" ? emptyAddress(region, name, mobile) : toVals(initial.find((a) => a.id === editing)!)} onSubmit={save} onCancel={() => setEditing(null)} busy={busy} serverErrors={errs} /></div>}
      <div className="grid g-auto-lg">{initial.map((a) => (
        <div key={a.id} className="card"><div className="row between"><strong>{a.label}</strong>{a.is_default && <span className="badge ok">Default</span>}</div>
          <p className="sm mt-1">{a.recipient_name} · {a.phone}</p><p className="sm muted">{[a.line1, a.line2, a.city, a.province, a.postcode].filter(Boolean).join(", ")}<br />{a.country === "UK" ? "United Kingdom" : "Pakistan"}</p>
          <div className="row mt-2"><button className="btn btn-soft btn-sm" onClick={() => setEditing(a.id)}><Pencil size={13} /> Edit</button><button className="btn btn-soft btn-sm" onClick={() => del(a.id)}><Trash2 size={13} /> Delete</button></div></div>))}</div>
      {initial.length === 0 && editing === null && <p className="muted">No saved addresses yet.</p>}
    </div>
  );
}

export function ProfileForm({ user }: { user: { fullName: string; mobile: string; email: string; region: "PK" | "UK" } }) {
  const router = useRouter(); const { toast } = useApp();
  const [name, setName] = useState(user.fullName); const [mobile, setMobile] = useState(user.mobile); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); const f: Record<string, string> = {};
    if (name.trim().length < 2) f.fullName = "Enter your full name";
    const m = normaliseMobile(mobile, user.region); if (!validMobile(m, user.region)) f.mobile = mobileMessage(user.region);
    setErrs(f); if (Object.keys(f).length) return; setBusy(true);
    try { await api("/api/account/profile", { method: "PATCH", body: { fullName: name, mobile: m } }); setMobile(m); toast("Profile updated", "ok"); router.refresh(); } catch (er) { if (er instanceof ApiError) setErrs(er.fields ?? {}); toast(er instanceof ApiError ? er.message : "Could not save", "err"); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate className="card" style={{ maxWidth: 560 }}>
      <div className="form-grid">
        <Field id="pn" label="Full name" error={errs.fullName}><input id="pn" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field id="pe" label="Email address" hint="Email cannot be changed here."><input id="pe" className="input" value={user.email} readOnly /></Field>
        <Field id="pm" label="Mobile number" error={errs.mobile} hint={user.region === "UK" ? "+44 followed by 10 digits starting with 7" : "+92 followed by 10 digits starting with 3"}><input id="pm" className="input" type="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
        <Field id="pr" label="Region" hint="Your region sets your display currency."><input id="pr" className="input" value={user.region === "UK" ? "United Kingdom (GBP)" : "Pakistan (PKR)"} readOnly /></Field>
      </div>
      <button className="btn btn-dark mt-3" disabled={busy}>{busy && <span className="spinner" />} Save changes</button>
    </form>
  );
}
