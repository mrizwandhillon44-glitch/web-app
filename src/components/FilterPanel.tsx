"use client";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { SlidersHorizontal, X, Ruler } from "lucide-react";

import { buildUrl, type ShopQuery } from "@/lib/shopQuery";
export type { ShopQuery };
interface Props { query: ShopQuery; categories: { slug: string; name: string; subs: { slug: string; name: string }[] }[]; facets: { sizes: string[]; colours: { name: string; hex: string }[]; minPrice: number; maxPrice: number }; symbol: string; resultCount: number }

function Body({ query, categories, facets, symbol, idp, go }: Props & { idp: string; go: (q: ShopQuery) => void }) {
  const [min, setMin] = useState(query.min ?? ""); const [max, setMax] = useState(query.max ?? "");
  useEffect(() => { setMin(query.min ?? ""); setMax(query.max ?? ""); }, [query.min, query.max]);
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const cat = categories.find((c) => c.slug === query.category);
  return (
    <div>
      <div className="f-group"><h4>Category</h4>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!query.category} onClick={() => go({ ...query, category: undefined, sub: undefined, sizes: [] })}>All</button>
          {categories.map((c) => <button type="button" key={c.slug} className="chip" aria-pressed={query.category === c.slug} onClick={() => go({ ...query, category: c.slug, sub: undefined, sizes: [] })}>{c.name}</button>)}
        </div></div>
      {cat && <div className="f-group"><h4>Sub-category</h4><div className="chips">
        {cat.subs.map((s) => <button type="button" key={s.slug} className="chip" aria-pressed={query.sub === s.slug} onClick={() => go({ ...query, sub: query.sub === s.slug ? undefined : s.slug })}>{s.name}</button>)}
      </div></div>}
      {facets.sizes.length > 0 && <div className="f-group"><h4>Size</h4><div className="chips">
        {facets.sizes.map((s) => <button type="button" key={s} className="chip" style={{ minWidth: 48 }} aria-pressed={query.sizes.includes(s)} onClick={() => go({ ...query, sizes: toggle(query.sizes, s) })}>{s.replace("UK ", "")}</button>)}
      </div><p className="xs muted mt-1">UK sizes (EU {"36–41"})</p></div>}
      <div className="f-group"><h4>Colour</h4><div className="chips" style={{ gap: ".5rem" }}>
        {facets.colours.map((c) => <button type="button" key={c.name} className="sw sw-sm" style={{ background: c.hex }} title={c.name} aria-label={c.name} aria-pressed={query.colours.includes(c.name)} onClick={() => go({ ...query, colours: toggle(query.colours, c.name) })} />)}
      </div>{query.colours.length > 0 && <p className="xs muted mt-1">{query.colours.join(", ")}</p>}</div>
      <div className="f-group"><h4>Price ({symbol})</h4>
        <form className="row gap-2" onSubmit={(e) => { e.preventDefault(); go({ ...query, min: min || undefined, max: max || undefined }); }}>
          <label className="sr-only" htmlFor={`${idp}-min`}>Minimum price</label><input id={`${idp}-min`} className="input" inputMode="numeric" placeholder={String(facets.minPrice)} value={min} onChange={(e) => setMin(e.target.value.replace(/[^\d.]/g, ""))} />
          <span aria-hidden="true">–</span>
          <label className="sr-only" htmlFor={`${idp}-max`}>Maximum price</label><input id={`${idp}-max`} className="input" inputMode="numeric" placeholder={String(facets.maxPrice)} value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} />
          <button className="btn btn-soft btn-sm">Go</button>
        </form></div>
      <div className="f-group col" style={{ gap: ".6rem" }}>
        <label className="check"><input type="checkbox" checked={!!query.stock} onChange={(e) => go({ ...query, stock: e.target.checked })} /> In stock only</label>
        <label className="check"><input type="checkbox" checked={!!query.sale} onChange={(e) => go({ ...query, sale: e.target.checked })} /> On sale</label>
      </div>
    </div>
  );
}

export default function FilterPanel(props: Props) {
  const router = useRouter(); const path = usePathname();
  const [open, setOpen] = useState(false);
  const go = (q: ShopQuery) => { router.push(buildUrl(q) as any, { scroll: false }); };
  const active = props.query.sizes.length + props.query.colours.length + (props.query.min || props.query.max ? 1 : 0) + (props.query.stock ? 1 : 0) + (props.query.sale ? 1 : 0) + (props.query.sub ? 1 : 0);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  useEffect(() => { setOpen(false); }, [path]);
  const clear = () => go({ sizes: [], colours: [], sort: props.query.sort, category: props.query.category, q: props.query.q });
  return (
    <>
      <aside className="filters filters-inline hide-md" aria-label="Filters"><Body {...props} idp="d" go={go} />{active > 0 && <button className="btn btn-soft btn-sm btn-block mt-2" onClick={clear}>Clear filters ({active})</button>}</aside>
      <div className="filter-fab show-md-only"><button className="btn btn-dark" onClick={() => setOpen(true)}><SlidersHorizontal size={16} /> Filters{active > 0 ? ` (${active})` : ""}</button></div>
      <div className={`drawer-backdrop${open ? " show" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`drawer left${open ? " open" : ""}`} aria-label="Filters" aria-hidden={!open}>
        <div className="drawer-head"><h2 className="h3">Filters</h2><button className="icon-btn" aria-label="Close filters" onClick={() => setOpen(false)}><X size={22} /></button></div>
        <div className="drawer-body"><Body {...props} idp="m" go={go} /></div>
        <div className="drawer-foot row"><button className="btn btn-soft grow" onClick={clear}>Clear</button><button className="btn btn-dark grow" onClick={() => setOpen(false)}>Show {props.resultCount} result{props.resultCount === 1 ? "" : "s"}</button></div>
      </aside>
    </>
  );
}

export function SortSelect({ query }: { query: ShopQuery }) {
  const router = useRouter();
  return (
    <div className="row gap-2"><label htmlFor="sort" className="sm muted nowrap">Sort by</label>
      <select id="sort" className="input select" style={{ minHeight: 40, width: "auto", borderRadius: 999 }} value={query.sort} onChange={(e) => router.push(buildUrl({ ...query, sort: e.target.value }) as any, { scroll: false })}>
        <option value="new">Newest</option><option value="best">Best selling</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
      </select></div>
  );
}
export { Ruler };
