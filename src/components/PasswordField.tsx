"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field } from "./ui";

export const pwChecks = (p: string) => [
  { ok: p.length >= 8, label: "8+ characters" }, { ok: /[A-Z]/.test(p), label: "Upper case" }, { ok: /[a-z]/.test(p), label: "Lower case" }, { ok: /\d/.test(p), label: "A number" },
];
export default function PasswordField({ id, label = "Password", value, onChange, error, meter, autoComplete = "current-password" }: { id: string; label?: string; value: string; onChange: (v: string) => void; error?: string; meter?: boolean; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  const checks = pwChecks(value); const score = checks.filter((c) => c.ok).length;
  return (
    <Field id={id} label={label} error={error}>
      <div style={{ position: "relative" }}>
        <input id={id} className="input" style={{ paddingRight: 48 }} type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : meter ? `${id}-rules` : undefined} />
        <button type="button" className="icon-btn" style={{ position: "absolute", right: 2, top: 1, width: 44, height: 44 }} aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      {meter && <>
        <div className="pw-meter" aria-hidden="true"><i style={{ width: `${(score / 4) * 100}%`, background: score <= 1 ? "var(--danger)" : score < 4 ? "var(--warn)" : "var(--ok)" }} /></div>
        <ul className="pw-rules" id={`${id}-rules`}>{checks.map((c) => <li key={c.label} className={c.ok ? "met" : ""}>{c.ok ? "✓" : "○"} {c.label}</li>)}</ul></>}
    </Field>
  );
}
