"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
import { Field, Note } from "./ui";
import ProductStatusSelect from "./ProductStatusSelect";
import { COLOURS } from "@/lib/catalogData";

type P = Record<string, any>;
export default function ProductForm({ product, categories }: { product: P | null; categories: { name: string; subs: { id: number; name: string }[] }[] }) {
  const router = useRouter(); const { toast } = useApp();
  const [v, setV] = useState({
    name: product?.name ?? "", code: product?.code ?? "", subcategoryId: String(product?.subcategory_id ?? ""), description: product?.description ?? "",
    pricePkr: product ? String(product.price_pkr) : "", salePricePkr: product?.sale_price_pkr ? String(product.sale_price_pkr) : "", material: product?.material ?? "", imageUrl: product?.image_url ?? "", isReturnable: product?.is_returnable ?? true,
  });
  const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [nv, setNv] = useState({ colour: "", size: "", material: "", openingStock: "0" }); const [vErr, setVErr] = useState<Record<string, string>>({}); const [vMsg, setVMsg] = useState("");
  const set = (k: string, val: any) => { setV((x) => ({ ...x, [k]: val })); setErrs((e) => ({ ...e, [k]: "" })); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try {
      const body = { ...v, pricePkr: Number(v.pricePkr), salePricePkr: v.salePricePkr === "" ? null : Number(v.salePricePkr), imageUrl: v.imageUrl || null };
      const r = await api<{ id: number }>(product ? `/api/staff/products/${product.id}` : "/api/staff/products", { method: product ? "PUT" : "POST", body });
      toast("Product saved", "ok");
      if (!product) router.push(`/admin/products/${r.id}`); else router.refresh();
    } catch (er) { if (er instanceof ApiError) { setErrs(er.fields ?? {}); setMsg(er.message); } }
    setBusy(false);
  };
  const addVariant = async (e: React.FormEvent) => {
    e.preventDefault(); setVErr({}); setVMsg("");
    try { await api(`/api/staff/products/${product!.id}/variants`, { body: { ...nv, openingStock: Number(nv.openingStock || 0) } }); toast("Variant added", "ok"); setNv({ colour: "", size: "", material: "", openingStock: "0" }); router.refresh(); }
    catch (er) { if (er instanceof ApiError) { setVErr(er.fields ?? {}); setVMsg(er.message); } }
  };
  return (
    <div className="split wide">
      <form className="panel" onSubmit={save} noValidate>
        <h2 className="h4 mb-2">Product details</h2>{msg && <div className="mb-2"><Note kind="danger">{msg}</Note></div>}
        <div className="form-grid two">
          <div className="span-2"><Field id="pf-name" label="Name" error={errs.name}><input id="pf-name" className="input" value={v.name} onChange={(e) => set("name", e.target.value)} /></Field></div>
          <Field id="pf-code" label="Product code" error={errs.code}><input id="pf-code" className="input mono" value={v.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="MS-HL-004" /></Field>
          <Field id="pf-sub" label="Category / sub-category" error={errs.subcategoryId}><select id="pf-sub" className="input select" value={v.subcategoryId} onChange={(e) => set("subcategoryId", e.target.value)}><option value="">Choose…</option>{categories.map((c) => <optgroup key={c.name} label={c.name}>{c.subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}</select></Field>
          <Field id="pf-price" label="Price (PKR, tax included)" error={errs.pricePkr}><input id="pf-price" className="input" inputMode="decimal" value={v.pricePkr} onChange={(e) => set("pricePkr", e.target.value.replace(/[^\d.]/g, ""))} /></Field>
          <Field id="pf-sale" label="Sale price (PKR, optional)" error={errs.salePricePkr} hint="Replaces the price; sale items get no further discounts."><input id="pf-sale" className="input" inputMode="decimal" value={v.salePricePkr} onChange={(e) => set("salePricePkr", e.target.value.replace(/[^\d.]/g, ""))} /></Field>
          <div className="span-2"><Field id="pf-desc" label="Description" error={errs.description}><textarea id="pf-desc" className="input" value={v.description} onChange={(e) => set("description", e.target.value)} /></Field></div>
          <Field id="pf-mat" label="Material (optional)"><input id="pf-mat" className="input" value={v.material} onChange={(e) => set("material", e.target.value)} /></Field>
          <Field id="pf-img" label="Photo URL (optional, https)" error={errs.imageUrl} hint="Leave empty to use the downloaded or automatic real photo"><input id="pf-img" className="input" value={v.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} /></Field>
          <label className="check span-2"><input type="checkbox" checked={v.isReturnable} onChange={(e) => set("isReturnable", e.target.checked)} /> Can be returned (untick for pierced jewellery)</label>
        </div>
        <button className="btn btn-dark mt-3" disabled={busy}>{busy && <span className="spinner" />} {product ? "Save changes" : "Create product (saved as hidden)"}</button>
      </form>
      {product && (
        <div className="col" style={{ gap: "1.25rem" }}>
          <div className="panel"><h2 className="h4 mb-2">Visibility</h2><ProductStatusSelect id={product.id} status={product.status} /><p className="xs muted mt-1">New products start hidden. Add at least one variant, then set the product to Active.</p></div>
          <div className="panel"><h2 className="h4 mb-2">Variants ({product.variants.length})</h2>
            <div className="table-wrap"><table className="tbl" style={{ minWidth: 420 }}><thead><tr><th>SKU</th><th>Size</th><th>Colour</th><th className="num">On hand</th><th>Status</th></tr></thead>
              <tbody>{product.variants.map((x: P) => <tr key={x.id}><td className="mono">{x.sku}</td><td>{x.size ?? "–"}</td><td><span className="dot" style={{ background: x.colour_hex, marginRight: 6 }} />{x.colour}{x.material ? ` · ${x.material}` : ""}</td><td className="num">{x.stock_on_hand}</td><td><ProductStatusSelect id={x.id} status={x.status} variant /></td></tr>)}</tbody></table></div>
            <form onSubmit={addVariant} className="mt-3" noValidate><h3 className="h4 mb-1">Add a variant</h3>{vMsg && <div className="mb-2"><Note kind="danger">{vMsg}</Note></div>}
              <div className="form-grid two">
                <Field id="nv-c" label="Colour" error={vErr.colour}><input id="nv-c" list="colours" className="input" value={nv.colour} onChange={(e) => setNv({ ...nv, colour: e.target.value })} /><datalist id="colours">{Object.keys(COLOURS).map((c) => <option key={c} value={c} />)}</datalist></Field>
                <Field id="nv-s" label="Size (e.g. UK 5, M)"><input id="nv-s" className="input" value={nv.size} onChange={(e) => setNv({ ...nv, size: e.target.value })} /></Field>
                <Field id="nv-m" label="Material (bags)"><input id="nv-m" className="input" value={nv.material} onChange={(e) => setNv({ ...nv, material: e.target.value })} /></Field>
                <Field id="nv-o" label="Opening stock"><input id="nv-o" className="input" inputMode="numeric" value={nv.openingStock} onChange={(e) => setNv({ ...nv, openingStock: e.target.value.replace(/\D/g, "") })} /></Field></div>
              <button className="btn btn-soft mt-2">Add variant</button></form></div>
        </div>)}
    </div>
  );
}
