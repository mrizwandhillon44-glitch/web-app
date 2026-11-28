"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import { fmt } from "@/lib/money";
import { fmtDate } from "@/lib/util";

type P = Record<string, any>;
const local = (d?: string) => { const x = d ? new Date(d) : new Date(); const p = (n: number) => String(n).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
export default function PromoManager({ promos }: { promos: P[] }) {
  const router = useRouter(); const { toast } = useApp();
  const blank = { code: "", kind: "percentage", value: "", startsAt: local(), endsAt: local(new Date(Date.now() + 30 * 864e5).toISOString()), minSpendPkr: "0", usageLimit: "", perCustomerLimit: "", isActive: true };
  const [editing, setEditing] = useState<number | "new" | null>(null); const [f, setF] = useState<P>(blank); const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState("");
  const edit = (p: P) => { setEditing(p.id); setF({ code: p.code, kind: p.kind, value: String(p.value), startsAt: local(p.starts_at), endsAt: local(p.ends_at), minSpendPkr: String(p.min_spend_pkr), usageLimit: p.usage_limit ?? "", perCustomerLimit: p.per_customer_limit ?? "", isActive: p.is_active }); setErrs({}); setMsg(""); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErrs({}); setMsg("");
    try { await api(editing === "new" ? "/api/staff/promos" : `/api/staff/promos/${editing}`, { method: editing === "new" ? "POST" : "PUT", body: { ...f, startsAt: f.startsAt, endsAt: f.endsAt + "T23:59:59" } }); toast("Promo saved", "ok"); setEditing(null); router.refresh(); }
    catch (er) { if (er instanceof ApiError) { setErrs(er.fields ?? {}); setMsg(er.message); } }
  };
  const del = async (p: P) => { if (!confirm(`Remove ${p.code}?`)) return; try { const r = await api<{ deactivated: boolean }>(`/api/staff/promos/${p.id}`, { method: "DELETE" }); toast(r.deactivated ? "Code was used, so it was deactivated instead" : "Code deleted", "ok"); router.refresh(); } catch (er) { toast(er instanceof ApiError ? er.message : "Failed", "err"); } };
  return (
    <div className="col" style={{ gap: "1.25rem" }}>
      {editing === null ? <div><button className="btn btn-dark" onClick={() => { setEditing("new"); setF(blank); setErrs({}); setMsg(""); }}>New promo code</button></div> : (
        <form className="panel" onSubmit={save} noValidate><h2 className="h4 mb-2">{editing === "new" ? "New promo code" : "Edit promo code"}</h2>{msg && <div className="mb-2"><Note kind="danger">{msg}</Note></div>}
          <div className="form-grid two">
            <Field id="pc-code" label="Code" error={errs.code}><input id="pc-code" className="input mono" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
            <Field id="pc-kind" label="Type"><select id="pc-kind" className="input select" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="percentage">Percentage off</option><option value="fixed">Fixed amount (PKR)</option></select></Field>
            <Field id="pc-val" label={f.kind === "percentage" ? "Percent" : "Amount (PKR)"} error={errs.value}><input id="pc-val" className="input" inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
            <Field id="pc-min" label="Minimum spend (PKR)" error={errs.minSpendPkr}><input id="pc-min" className="input" inputMode="decimal" value={f.minSpendPkr} onChange={(e) => setF({ ...f, minSpendPkr: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
            <Field id="pc-s" label="Starts" error={errs.startsAt}><input id="pc-s" type="date" className="input" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></Field>
            <Field id="pc-e" label="Ends (end of day)" error={errs.endsAt}><input id="pc-e" type="date" className="input" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} /></Field>
            <Field id="pc-u" label="Total usage limit" hint="Blank = unlimited"><input id="pc-u" className="input" inputMode="numeric" value={f.usageLimit} onChange={(e) => setF({ ...f, usageLimit: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field id="pc-pc" label="Per-customer limit" hint="Blank = unlimited"><input id="pc-pc" className="input" inputMode="numeric" value={f.perCustomerLimit} onChange={(e) => setF({ ...f, perCustomerLimit: e.target.value.replace(/\D/g, "") })} /></Field>
            <label className="check span-2"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active</label></div>
          <div className="row mt-3"><button className="btn btn-dark">Save</button><button type="button" className="btn btn-soft" onClick={() => setEditing(null)}>Cancel</button></div></form>)}
      <div className="panel"><div className="table-wrap"><table className="tbl"><thead><tr><th>Code</th><th>Discount</th><th>Valid</th><th className="num">Min spend</th><th className="num">Used</th><th>Limits</th><th>State</th><th /></tr></thead>
        <tbody>{promos.map((p) => { const now = Date.now(); const state = !p.is_active ? "Inactive" : new Date(p.ends_at).getTime() < now ? "Expired" : new Date(p.starts_at).getTime() > now ? "Scheduled" : "Live";
          return <tr key={p.id}><td className="mono bold">{p.code}</td><td>{p.kind === "percentage" ? `${p.value}%` : fmt(p.value, "PKR")}</td><td className="nowrap">{fmtDate(p.starts_at, false)} → {fmtDate(p.ends_at, false)}</td><td className="num">{p.min_spend_pkr > 0 ? fmt(p.min_spend_pkr, "PKR") : "–"}</td><td className="num">{p.used}{p.usage_limit ? ` / ${p.usage_limit}` : ""}</td><td>{p.per_customer_limit ? `${p.per_customer_limit} per customer` : "–"}</td><td><span className={`badge ${state === "Live" ? "ok" : state === "Scheduled" ? "info" : "out"}`}>{state}</span></td><td className="nowrap"><button className="link bold" onClick={() => edit(p)}>Edit</button> · <button className="link" onClick={() => del(p)}>Remove</button></td></tr>; })}</tbody></table></div></div>
    </div>
  );
}
