"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
export default function CategoryManager({ cats }: { cats: { id: number; name: string; slug: string; is_active: boolean; subs: { id: number; name: string }[] }[] }) {
  const router = useRouter(); const { toast } = useApp();
  const [name, setName] = useState(""); const [sub, setSub] = useState<Record<number, string>>({});
  const call = async (body: Record<string, unknown>, ok: string) => { try { await api("/api/staff/categories", { body }); toast(ok, "ok"); router.refresh(); } catch (e) { toast(e instanceof ApiError ? e.message : "Could not save", "err"); } };
  return (
    <div className="col" style={{ gap: "1.25rem" }}>
      <div className="grid g-auto-lg">{cats.map((c) => (
        <div key={c.id} className="panel"><div className="row between"><h2 className="h4">{c.name}</h2><label className="check"><input type="checkbox" checked={c.is_active} onChange={(e) => call({ type: "category", id: c.id, name: c.name, isActive: e.target.checked }, e.target.checked ? "Category shown" : "Category hidden")} /> Visible</label></div>
          <div className="chips mt-2">{c.subs.map((s) => <span key={s.id} className="badge soft">{s.name}</span>)}</div>
          <form className="input-group mt-3" onSubmit={(e) => { e.preventDefault(); if (sub[c.id]?.trim()) { call({ type: "subcategory", categoryId: c.id, name: sub[c.id] }, "Sub-category added"); setSub({ ...sub, [c.id]: "" }); } }}><label className="sr-only" htmlFor={`s${c.id}`}>New sub-category</label><input id={`s${c.id}`} className="input" placeholder="New sub-category" value={sub[c.id] ?? ""} onChange={(e) => setSub({ ...sub, [c.id]: e.target.value })} /><button className="btn btn-soft">Add</button></form></div>))}</div>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { call({ type: "category", name }, "Category created"); setName(""); } }}><h2 className="h4 mb-2">New category</h2><div className="input-group" style={{ maxWidth: 420 }}><label className="sr-only" htmlFor="nc">Category name</label><input id="nc" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Category name" /><button className="btn btn-dark">Create</button></div></form>
    </div>
  );
}
