"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import PasswordField from "./PasswordField";
import { fmtDate } from "@/lib/util";

const ROLES: Record<string, string> = { customer: "Customer", order_handler: "Order handler", warehouse: "Warehouse / dispatch", admin: "Administrator" };
export default function UserManager({ users, meId }: { users: Record<string, any>[]; meId: number }) {
  const router = useRouter(); const { toast } = useApp();
  const [f, setF] = useState({ fullName: "", email: "", mobile: "", password: "", role: "order_handler" }); const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(""); const [show, setShow] = useState(false);
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErrs({}); setMsg("");
    try { await api("/api/staff/users", { body: f }); toast("Staff account created", "ok"); setF({ fullName: "", email: "", mobile: "", password: "", role: "order_handler" }); setShow(false); router.refresh(); }
    catch (er) { if (er instanceof ApiError) { setErrs(er.fields ?? {}); setMsg(er.message); } }
  };
  const upd = async (id: number, body: any, ok: string) => { try { await api(`/api/staff/users/${id}`, { method: "PUT", body }); toast(ok, "ok"); router.refresh(); } catch (er) { toast(er instanceof ApiError ? er.message : "Failed", "err"); } };
  return (
    <div className="col" style={{ gap: "1.25rem" }}>
      {!show ? <div><button className="btn btn-dark" onClick={() => setShow(true)}>New staff account</button></div> : (
        <form className="panel" onSubmit={create} noValidate><h2 className="h4 mb-2">New staff account</h2>{msg && <div className="mb-2"><Note kind="danger">{msg}</Note></div>}
          <div className="form-grid two"><Field id="u-n" label="Full name" error={errs.fullName}><input id="u-n" className="input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
            <Field id="u-e" label="Email" error={errs.email}><input id="u-e" className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field id="u-m" label="Mobile (+92…)" error={errs.mobile}><input id="u-m" className="input" type="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></Field>
            <Field id="u-r" label="Role"><select id="u-r" className="input select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="order_handler">Order handler</option><option value="warehouse">Warehouse / dispatch</option><option value="admin">Administrator</option></select></Field>
            <div className="span-2"><PasswordField id="u-p" label="Temporary password" value={f.password} onChange={(p) => setF({ ...f, password: p })} error={errs.password} meter autoComplete="new-password" /></div></div>
          <div className="row mt-3"><button className="btn btn-dark">Create account</button><button type="button" className="btn btn-soft" onClick={() => setShow(false)}>Cancel</button></div></form>)}
      <div className="panel"><div className="table-wrap"><table className="tbl"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Region</th><th>Verified</th><th>Status</th><th>Joined</th><th /></tr></thead>
        <tbody>{users.map((u) => { const locked = u.locked_until && new Date(u.locked_until) > new Date(); return <tr key={u.id}><td><strong>{u.full_name}</strong><br /><span className="xs muted">{u.mobile}</span></td><td className="break">{u.email}</td>
          <td><select aria-label={`Role for ${u.full_name}`} className="input select" style={{ minHeight: 36, width: 170, fontSize: ".82rem" }} value={u.role} disabled={u.id === meId} onChange={(e) => upd(u.id, { role: e.target.value }, "Role updated")}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
          <td>{u.region}</td><td>{u.email_verified ? "Yes" : "No"}</td><td>{!u.is_active ? <span className="badge out">Disabled</span> : locked ? <span className="badge low">Locked</span> : <span className="badge ok">Active</span>}</td><td className="nowrap">{fmtDate(u.created_at, false)}</td>
          <td className="nowrap">{locked && <button className="link bold" onClick={() => upd(u.id, { unlock: true }, "Account unlocked")}>Unlock</button>}{u.id !== meId && <> {locked && "· "}<button className="link" onClick={() => upd(u.id, { isActive: !u.is_active }, u.is_active ? "Account disabled" : "Account enabled")}>{u.is_active ? "Disable" : "Enable"}</button></>}</td></tr>; })}</tbody></table></div></div>
    </div>
  );
}
