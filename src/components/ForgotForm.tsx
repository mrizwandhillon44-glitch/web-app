"use client";
import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/apiClient";
import { Field, Note } from "./ui";
export default function ForgotForm() {
  const [email, setEmail] = useState(""); const [err, setErr] = useState(""); const [done, setDone] = useState<{ message: string; devLink?: string } | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr("Enter a valid email address"); return; }
    setBusy(true);
    try { setDone(await api("/api/auth/forgot", { body: { email } })); } catch (er) { setErr(er instanceof ApiError ? er.message : "Something went wrong"); }
    setBusy(false);
  };
  if (done) return <div className="col"><Note kind="ok">{done.message}</Note>{done.devLink && <Note kind="info">Demo mode: <a className="link" href={done.devLink}>open the reset link</a>.</Note>}<Link href="/login" className="btn btn-soft">Back to sign in</Link></div>;
  return <form onSubmit={submit} noValidate className="col" style={{ gap: "1rem" }}><Field id="email" label="Email address" error={err}><input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
    <button className="btn btn-dark btn-lg btn-block" disabled={busy}>{busy && <span className="spinner" />} Send reset link</button><Link href="/login" className="link sm center-text">Back to sign in</Link></form>;
}
