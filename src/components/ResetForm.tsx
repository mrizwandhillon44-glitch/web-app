"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/apiClient";
import { passwordSchema } from "@/lib/validation";
import { Note } from "./ui";
import PasswordField from "./PasswordField";
export default function ResetForm({ token }: { token: string }) {
  const [pw, setPw] = useState(""); const [c, setC] = useState(""); const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  if (!token) return <Note kind="danger">This reset link is missing its token. <Link className="link" href="/forgot-password">Request a new link</Link>.</Note>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); const f: Record<string, string> = {}; const r = passwordSchema.safeParse(pw);
    if (!r.success) f.password = r.error.issues[0].message; if (pw !== c) f.confirm = "Passwords do not match";
    setErrs(f); setMsg(""); if (Object.keys(f).length) return; setBusy(true);
    try { await api("/api/auth/reset", { body: { token, password: pw } }); setDone(true); } catch (er) { setMsg(er instanceof ApiError ? er.message : "Something went wrong"); }
    setBusy(false);
  };
  if (done) return <div className="col"><Note kind="ok">Your password was changed. You can now sign in.</Note><Link href="/login" className="btn btn-dark btn-lg">Sign in</Link></div>;
  return <form onSubmit={submit} noValidate className="col" style={{ gap: "1rem" }}>{msg && <Note kind="danger">{msg} <Link className="link" href="/forgot-password">Request a new link</Link></Note>}
    <PasswordField id="pw" label="New password" value={pw} onChange={setPw} error={errs.password} meter autoComplete="new-password" /><PasswordField id="pw2" label="Confirm new password" value={c} onChange={setC} error={errs.confirm} autoComplete="new-password" />
    <button className="btn btn-dark btn-lg btn-block" disabled={busy}>{busy && <span className="spinner" />} Change password</button></form>;
}
