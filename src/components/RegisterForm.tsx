"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { api, ApiError, getGuestCart } from "@/lib/apiClient";
import { registerSchema, normaliseMobile, mobileMessage, validMobile } from "@/lib/validation";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import PasswordField from "./PasswordField";

export default function RegisterForm({ next }: { next: string }) {
  const { currency, afterLogin } = useApp();
  const [v, setV] = useState({ fullName: "", email: "", mobile: "", password: "", confirm: "", region: (currency === "GBP" ? "UK" : "PK") as "PK" | "UK", terms: false });
  const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ devLink?: string } | null>(null);
  const set = (k: string, val: any) => { setV((x) => ({ ...x, [k]: val })); setErrs((e) => ({ ...e, [k]: "" })); };
  const blurMobile = () => { if (v.mobile) { const m = normaliseMobile(v.mobile, v.region); if (!validMobile(m, v.region)) setErrs((e) => ({ ...e, mobile: mobileMessage(v.region) })); else set("mobile", m); } };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg("");
    const r = registerSchema.safeParse(v); const f: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) f[String(i.path[0])] ||= i.message;
    if (v.password !== v.confirm) f.confirm = "Passwords do not match";
    if (!v.terms) f.terms = "Please accept the terms to continue";
    setErrs(f); if (Object.keys(f).length) return;
    setBusy(true);
    try { const r2 = await api<{ devLink?: string }>("/api/auth/register", { body: { fullName: v.fullName, email: v.email, mobile: v.mobile, password: v.password, region: v.region, guestCart: getGuestCart() } }); afterLogin(); setDone({ devLink: r2.devLink }); }
    catch (er) { if (er instanceof ApiError) { setErrs(er.fields ?? {}); setMsg(er.message); } else setMsg("Something went wrong."); }
    setBusy(false);
  };
  if (done) return (
    <div className="col" style={{ gap: "1rem" }}>
      <div className="center-text"><CheckCircle2 size={48} color="var(--ok)" style={{ margin: "0 auto" }} /><h2 className="h2 mt-2">Account created</h2></div>
      <Note kind="info">We sent a verification link to <strong>{v.email}</strong>. You need to verify your email before placing your first order. {done.devLink && <>Demo mode: <a className="link" href={done.devLink}>verify now</a>.</>}</Note>
      <Link href={next || "/account"} onClick={(e) => { e.preventDefault(); window.location.href = next || "/account"; }} className="btn btn-dark btn-lg btn-block">Continue</Link>
    </div>);
  return (
    <form onSubmit={submit} noValidate className="col" style={{ gap: "1rem" }}>
      {msg && <Note kind="danger">{msg}</Note>}
      <Field id="name" label="Full name" error={errs.fullName}><input id="name" className="input" autoComplete="name" value={v.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
      <Field id="email" label="Email address" error={errs.email} hint="Used to sign in. Must be unique."><input id="email" className="input" type="email" inputMode="email" autoComplete="email" value={v.email} onChange={(e) => set("email", e.target.value)} /></Field>
      <Field id="region" label="Region" error={errs.region} hint="Sets your currency: Pakistan pays in PKR, United Kingdom in GBP."><select id="region" className="input select" value={v.region} onChange={(e) => set("region", e.target.value)}><option value="PK">Pakistan (Rs PKR)</option><option value="UK">United Kingdom (£ GBP)</option></select></Field>
      <Field id="mobile" label="Mobile number" error={errs.mobile} hint={v.region === "UK" ? "+44 followed by 10 digits starting with 7" : "+92 followed by 10 digits starting with 3"}><input id="mobile" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder={v.region === "UK" ? "+44 7700 900123" : "+92 300 1234567"} value={v.mobile} onChange={(e) => set("mobile", e.target.value)} onBlur={blurMobile} /></Field>
      <PasswordField id="password" label="Password" value={v.password} onChange={(x) => set("password", x)} error={errs.password} meter autoComplete="new-password" />
      <PasswordField id="confirm" label="Confirm password" value={v.confirm} onChange={(x) => set("confirm", x)} error={errs.confirm} autoComplete="new-password" />
      <div className={`field${errs.terms ? " invalid" : ""}`}><label className="check"><input type="checkbox" checked={v.terms} onChange={(e) => set("terms", e.target.checked)} /> <span>I agree to the terms of sale and the <Link className="link" href="/about#privacy">privacy notice</Link>. I understand Maison Sole will contact me to confirm orders.</span></label>{errs.terms && <div className="err">{errs.terms}</div>}</div>
      <button className="btn btn-dark btn-lg btn-block" disabled={busy}>{busy && <span className="spinner" />} Create account</button>
      <p className="sm center-text">Already registered? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">Sign in</Link></p>
    </form>
  );
}
