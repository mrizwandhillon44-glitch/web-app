"use client";
import { useState } from "react";
import { addressSchema, PROVINCES, normaliseMobile } from "@/lib/validation";
import { Field } from "./ui";

export interface AddressValues { label: string; recipientName: string; phone: string; line1: string; line2: string; city: string; province: string; postcode: string; country: "PK" | "UK"; isDefault: boolean }
export const emptyAddress = (country: "PK" | "UK" = "PK", name = "", phone = ""): AddressValues => ({ label: "Home", recipientName: name, phone, line1: "", line2: "", city: "", province: "", postcode: "", country, isDefault: false });

/** Address form with the Annexe A2 rules: Pakistan needs city + province, UK needs a valid postcode, mobile format per country. */
export default function AddressForm({ initial, onSubmit, onCancel, submitLabel = "Save address", lockCountry, busy, serverErrors, idp = "a" }: {
  initial: AddressValues; onSubmit: (v: AddressValues) => void | Promise<void>; onCancel?: () => void; submitLabel?: string; lockCountry?: boolean; busy?: boolean; serverErrors?: Record<string, string>; idp?: string;
}) {
  const [v, setV] = useState<AddressValues>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof AddressValues, val: string | boolean) => { setV((x) => ({ ...x, [k]: val })); setErrs((e) => ({ ...e, [k]: "" })); };
  const all = { ...errs, ...(serverErrors ?? {}) };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = addressSchema.safeParse(v);
    if (!r.success) { const f: Record<string, string> = {}; for (const i of r.error.issues) f[String(i.path[0])] ||= i.message; setErrs(f); return; }
    await onSubmit({ ...v, phone: normaliseMobile(v.phone, v.country) });
  };
  const uk = v.country === "UK";
  return (
    <form onSubmit={submit} noValidate className="form-grid two">
      <Field id={`${idp}-country`} label="Delivery country" error={all.country}>
        <select id={`${idp}-country`} className="input select" value={v.country} disabled={lockCountry} onChange={(e) => set("country", e.target.value)}>
          <option value="PK">Pakistan (prices in PKR)</option><option value="UK">United Kingdom (prices in GBP)</option>
        </select>
      </Field>
      <Field id={`${idp}-label`} label="Address name" error={all.label}><input id={`${idp}-label`} className="input" value={v.label} onChange={(e) => set("label", e.target.value)} placeholder="Home, Office…" /></Field>
      <Field id={`${idp}-name`} label="Recipient name" error={all.recipientName}><input id={`${idp}-name`} className="input" autoComplete="name" value={v.recipientName} onChange={(e) => set("recipientName", e.target.value)} /></Field>
      <Field id={`${idp}-phone`} label="Mobile number" error={all.phone} hint={uk ? "+44 followed by 10 digits starting with 7" : "+92 followed by 10 digits starting with 3"}>
        <input id={`${idp}-phone`} className="input" type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} placeholder={uk ? "+44 7700 900123" : "+92 300 1234567"} /></Field>
      <div className="span-2"><Field id={`${idp}-line1`} label="Street address" error={all.line1}><input id={`${idp}-line1`} className="input" autoComplete="address-line1" value={v.line1} onChange={(e) => set("line1", e.target.value)} /></Field></div>
      <div className="span-2"><Field id={`${idp}-line2`} label="Apartment, area (optional)" error={all.line2}><input id={`${idp}-line2`} className="input" autoComplete="address-line2" value={v.line2} onChange={(e) => set("line2", e.target.value)} /></Field></div>
      <Field id={`${idp}-city`} label="City" error={all.city}><input id={`${idp}-city`} className="input" autoComplete="address-level2" value={v.city} onChange={(e) => set("city", e.target.value)} /></Field>
      {uk ? (
        <Field id={`${idp}-post`} label="Postcode" error={all.postcode}><input id={`${idp}-post`} className="input" autoComplete="postal-code" value={v.postcode} onChange={(e) => set("postcode", e.target.value.toUpperCase())} placeholder="SW1A 1AA" /></Field>
      ) : (
        <Field id={`${idp}-prov`} label="Province" error={all.province}>
          <select id={`${idp}-prov`} className="input select" value={v.province} onChange={(e) => set("province", e.target.value)}><option value="">Choose province…</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
      )}
      <label className="check span-2"><input type="checkbox" checked={v.isDefault} onChange={(e) => set("isDefault", e.target.checked)} /> Make this my default address</label>
      <div className="row wrap span-2">
        <button className="btn btn-dark" disabled={busy}>{busy ? <span className="spinner" /> : null} {submitLabel}</button>
        {onCancel && <button type="button" className="btn btn-soft" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
