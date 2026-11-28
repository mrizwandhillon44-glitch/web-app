"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ApiError, getGuestCart } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import PasswordField from "./PasswordField";

export default function LoginForm({ next }: { next: string }) {
  const { afterLogin } = useApp();
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<{ text: string; locked?: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); const f: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = "Enter a valid email address";
    if (!pw) f.password = "Enter your password";
    setErrs(f); setMsg(null); if (Object.keys(f).length) return;
    setBusy(true);
    try {
      const r = await api<{ user: { role: string } }>("/api/auth/login", { body: { email, password: pw, guestCart: getGuestCart() } });
      afterLogin();
      window.location.href = next || (r.user.role === "customer" ? "/account" : "/admin");
    } catch (er) { if (er instanceof ApiError) { setMsg({ text: er.message, locked: er.code === "LOCKED" }); setErrs(er.fields ?? {}); } else setMsg({ text: "Something went wrong." }); setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="col" style={{ gap: "1rem" }}>
      {msg && <Note kind={msg.locked ? "warn" : "danger"}>{msg.text}</Note>}
      <Field id="email" label="Email address" error={errs.email}><input id="email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errs.email} /></Field>
      <PasswordField id="password" value={pw} onChange={setPw} error={errs.password} />
      <div className="row between wrap"><span className="xs muted">5 failed attempts lock the account for 15 minutes.</span><Link href="/forgot-password" className="link sm">Forgot password?</Link></div>
      <button className="btn btn-dark btn-lg btn-block" disabled={busy}>{busy && <span className="spinner" />} Sign in</button>
      <p className="sm center-text">New to Maison Sole? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">Create an account</Link></p>
    </form>
  );
}
