"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import { fmtDate } from "@/lib/util";
import type { Rules } from "@/lib/rules";

export default function SettingsForm({ rules, rates }: { rules: Rules; rates: { id: number; pkr_per_gbp: number; source: string; fetched_at: string }[] }) {
  const router = useRouter(); const { toast } = useApp();
  const [r, setR] = useState<any>(JSON.parse(JSON.stringify({ ...rules, fxMarginPct: Math.round((rules.fxMarginMultiplier - 1) * 10000) / 100 })));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<{ msg: string; fields?: Record<string, string> } | null>(null);
  const [manual, setManual] = useState(""); const [fxMsg, setFxMsg] = useState<{ ok: boolean; text: string } | null>(null); const [fxBusy, setFxBusy] = useState(false);
  const set = (path: string, val: any) => setR((x: any) => { const n = JSON.parse(JSON.stringify(x)); const p = path.split("."); let o = n; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = val; return n; });
  const get = (path: string) => path.split(".").reduce((o: any, k) => o?.[k], r);
  const Num = ({ path, label, hint, step = "any" }: { path: string; label: string; hint?: string; step?: string }) => (
    <Field id={`s-${path}`} label={label} hint={hint} error={err?.fields?.[path]}><input id={`s-${path}`} className="input" type="number" step={step} inputMode="decimal" value={get(path) ?? ""} onChange={(e) => set(path, e.target.value === "" ? "" : Number(e.target.value))} /></Field>);

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const { fxMarginPct, ...rest } = r;
    try { await api("/api/staff/settings", { method: "PUT", body: { ...rest, fxMarginMultiplier: 1 + Number(fxMarginPct) / 100 } }); toast("Settings saved", "ok"); router.refresh(); }
    catch (er) { if (er instanceof ApiError) setErr({ msg: er.message, fields: er.fields }); }
    setBusy(false);
  };
  const fx = async (body: any) => {
    setFxBusy(true); setFxMsg(null);
    try { const res = await api<any>("/api/staff/fx", { body }); setFxMsg({ ok: res.ok !== false, text: body.action === "refresh" ? (res.ok ? `Rate ${res.rate} (${res.source}${res.stale ? ", last stored — live source unreachable" : ""}).` : res.message) : "Manual rate saved." }); router.refresh(); }
    catch (er) { setFxMsg({ ok: false, text: er instanceof ApiError ? er.message : "Failed" }); }
    setFxBusy(false);
  };
  const latest = rates[0]; const ageH = latest ? (Date.now() - new Date(latest.fetched_at).getTime()) / 3.6e6 : Infinity;
  const band = (c: "PK" | "UK") => (
    <div><h3 className="h4 mb-1">{c === "PK" ? "Pakistan (Rs)" : "United Kingdom (£)"} delivery bands</h3><p className="xs muted mb-1">Goods below the amount pay the fee; at or above the last amount delivery is free.</p>
      {(r.delivery[c] as any[]).map((b, i) => <div key={i} className="row gap-2 mb-1"><span className="xs">Below</span><input aria-label="Below amount" className="input" type="number" step="any" value={b.below} onChange={(e) => set(`delivery.${c}.${i}.below`, Number(e.target.value))} /><span className="xs">fee</span><input aria-label="Fee" className="input" type="number" step="any" value={b.fee} onChange={(e) => set(`delivery.${c}.${i}.fee`, Number(e.target.value))} /></div>)}
      {err?.fields?.[`delivery.${c}`] && <p className="err" style={{ color: "var(--danger)", fontSize: ".8rem" }}>{err.fields[`delivery.${c}`]}</p>}</div>);

  return (
    <div className="col" style={{ gap: "1.25rem" }}>
      <section className="panel"><h2 className="h4 mb-1">Exchange rate (PKR per £1)</h2>
        <p className="sm muted mb-2">Refreshed from a live source at least every {rules.fxRefreshHours} hours. If the source fails the last stored rate is used while it is under {rules.fxMaxAgeHours} hours old; after that UK checkout is disabled with a clear message.</p>
        <div className="stats mb-2" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
          <div className="stat"><div className="lbl">Current rate</div><div className="num">{latest ? `Rs ${Number(latest.pkr_per_gbp).toFixed(2)}` : "none"}</div><div className="sub">{latest?.source}</div></div>
          <div className="stat"><div className="lbl">Age</div><div className="num">{Number.isFinite(ageH) ? `${ageH < 1 ? "<1" : Math.round(ageH)} h` : "–"}</div><div className="sub">{ageH < rules.fxRefreshHours ? "fresh" : ageH < rules.fxMaxAgeHours ? "stale — fallback in use" : "too old — UK checkout disabled"}</div></div></div>
        {fxMsg && <div className="mb-2"><Note kind={fxMsg.ok ? "ok" : "warn"}>{fxMsg.text}</Note></div>}
        <div className="row wrap"><button className="btn btn-dark" disabled={fxBusy} onClick={() => fx({ action: "refresh" })}>{fxBusy && <span className="spinner" />} Refresh from live source</button>
          <form className="input-group" style={{ maxWidth: 340 }} onSubmit={(e) => { e.preventDefault(); fx({ action: "manual", rate: Number(manual) }); }}><label className="sr-only" htmlFor="mr">Manual rate</label><input id="mr" className="input" type="number" step="0.01" placeholder="Manual rate e.g. 372.50" value={manual} onChange={(e) => setManual(e.target.value)} /><button className="btn btn-soft">Set manually</button></form></div>
        <div className="table-wrap mt-2"><table className="tbl" style={{ minWidth: 360 }}><thead><tr><th>When</th><th className="num">Rate</th><th>Source</th></tr></thead><tbody>{rates.map((x) => <tr key={x.id}><td>{fmtDate(x.fetched_at)}</td><td className="num">{Number(x.pkr_per_gbp).toFixed(4)}</td><td>{x.source}</td></tr>)}</tbody></table></div></section>

      <form onSubmit={save} noValidate className="col" style={{ gap: "1.25rem" }}>
        {err && <div role="alert"><Note kind="danger">{err.msg}</Note></div>}
        <section className="panel"><h2 className="h4 mb-2">Currency &amp; tax</h2><div className="form-grid two"><Num path="fxMarginPct" label="Currency-conversion margin (%)" hint="GBP price = (PKR ÷ rate) × (1 + margin)" /><Num path="tax.PK" label="Pakistan sales tax (%)" /><Num path="tax.UK" label="UK VAT (%)" /></div></section>
        <section className="panel"><h2 className="h4 mb-2">Discounts</h2><div className="form-grid two"><Num path="bundlePct" label="Bundle offer (% off cheapest handbag)" /><Num path="discountCapPct" label="Discount cap (% of full-price goods)" /></div>
          <h3 className="h4 mt-3 mb-1">Loyalty tiers</h3>{(r.loyalty as any[]).map((t, i) => <div key={i} className="row gap-2 mb-1 wrap"><input aria-label="Tier name" className="input" style={{ maxWidth: 140 }} value={t.tier} onChange={(e) => set(`loyalty.${i}.tier`, e.target.value)} /><span className="xs">from Rs</span><input aria-label="Minimum 12-month spend" className="input" style={{ maxWidth: 160 }} type="number" value={t.minSpendPkr} onChange={(e) => set(`loyalty.${i}.minSpendPkr`, Number(e.target.value))} /><input aria-label="Discount percent" className="input" style={{ maxWidth: 100 }} type="number" step="any" value={t.pct} onChange={(e) => set(`loyalty.${i}.pct`, Number(e.target.value))} /><span className="xs">%</span></div>)}
          {err?.fields?.loyalty && <p className="err" style={{ color: "var(--danger)", fontSize: ".8rem" }}>{err.fields.loyalty}</p>}</section>
        <section className="panel"><h2 className="h4 mb-2">Order limits (goods after discounts)</h2><div className="form-grid two"><Num path="limits.PK.min" label="Pakistan minimum (Rs)" /><Num path="limits.PK.max" label="Pakistan maximum (Rs)" /><Num path="limits.UK.min" label="UK minimum (£)" /><Num path="limits.UK.max" label="UK maximum (£)" /><Num path="limits.maxQtyPerVariant" label="Max quantity of one variant per order" /></div></section>
        <section className="panel"><h2 className="h4 mb-2">Delivery &amp; cash on delivery</h2><div className="grid g-md-2">{band("PK")}{band("UK")}</div><div className="form-grid two mt-3"><Num path="cod.fee" label="Cash-on-delivery fee (Rs)" /><Num path="cod.maxOrderPkr" label="Cash-on-delivery maximum order (Rs)" /></div></section>
        <section className="panel"><h2 className="h4 mb-2">Confirmation, delivery &amp; returns</h2><div className="form-grid two"><Num path="confirmHours" label="Confirmation window (hours)" /><Num path="bankTransferHours" label="Bank-transfer window (hours)" /><Num path="maxContactAttempts" label="Max no-response contact attempts" /><Num path="extraDeliveryAttempts" label="Further delivery attempts after the first" /><Num path="returnDays" label="Return window (days)" /><Num path="lowStockThreshold" label="Low-stock threshold (units)" /></div></section>
        <section className="panel"><h2 className="h4 mb-2">Security, carts &amp; exchange rate</h2><div className="form-grid two"><Num path="lockout.maxAttempts" label="Failed logins before lockout" /><Num path="lockout.minutes" label="Lockout length (minutes)" /><Num path="resetLinkMinutes" label="Password-reset link lifetime (minutes)" /><Num path="cartDays" label="Saved cart lifetime (days)" /><Num path="rateLockMinutes" label="Exchange-rate lock (minutes)" /><Num path="fxRefreshHours" label="Rate refresh interval (hours)" /><Num path="fxMaxAgeHours" label="Max age of fallback rate (hours)" /><Num path="maxAddresses" label="Saved addresses per customer" /></div></section>
        <div><button className="btn btn-dark btn-lg" disabled={busy}>{busy && <span className="spinner" />} Save settings</button></div>
      </form>
    </div>
  );
}
