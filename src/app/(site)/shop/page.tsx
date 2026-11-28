import Link from "next/link";
import type { Metadata } from "next";
import { SearchX, X } from "lucide-react";
import { getCategories, getFacets, getPriceCtx, listProducts } from "@/lib/catalogue";
import ProductGrid from "@/components/ProductGrid";
import FilterPanel, { SortSelect } from "@/components/FilterPanel";
import { buildUrl, type ShopQuery } from "@/lib/shopQuery";
import { Crumbs, Empty, Note } from "@/components/ui";
import { fmt } from "@/lib/money";

export const metadata: Metadata = { title: "Shop" };
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) => (one(v) ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);

export default async function Shop({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [ctx, categories] = await Promise.all([getPriceCtx(), getCategories()]);
  const sort = (["new", "best", "price_asc", "price_desc"].includes(one(sp.sort) ?? "") ? one(sp.sort) : "new") as ShopQuery["sort"];
  const query: ShopQuery = {
    category: categories.some((c) => c.slug === one(sp.category)) ? one(sp.category) : undefined, sub: one(sp.sub), q: one(sp.q)?.slice(0, 60),
    sizes: list(sp.sizes), colours: list(sp.colours), min: one(sp.min), max: one(sp.max), stock: one(sp.stock) === "1", sale: one(sp.sale) === "1", sort,
  };
  const [facets, products] = await Promise.all([
    getFacets(query.category, ctx),
    listProducts({ category: query.category, sub: query.sub, q: query.q, sizes: query.sizes, colours: query.colours, min: Number(query.min) || undefined, max: Number(query.max) || undefined, inStock: query.stock, onSale: query.sale, sort: sort as "new" }, ctx),
  ]);
  const cat = categories.find((c) => c.slug === query.category);
  const symbol = ctx.currency === "GBP" ? "£" : "Rs";
  const chips: { label: string; to: ShopQuery }[] = [];
  if (query.q) chips.push({ label: `“${query.q}”`, to: { ...query, q: undefined } });
  if (query.sub) chips.push({ label: cat?.subs.find((s) => s.slug === query.sub)?.name ?? query.sub, to: { ...query, sub: undefined } });
  query.sizes.forEach((s) => chips.push({ label: `Size ${s.replace("UK ", "")}`, to: { ...query, sizes: query.sizes.filter((x) => x !== s) } }));
  query.colours.forEach((c) => chips.push({ label: c, to: { ...query, colours: query.colours.filter((x) => x !== c) } }));
  if (query.min || query.max) chips.push({ label: `${symbol} ${query.min || facets.minPrice} – ${query.max || facets.maxPrice}`, to: { ...query, min: undefined, max: undefined } });
  if (query.stock) chips.push({ label: "In stock", to: { ...query, stock: false } });
  if (query.sale) chips.push({ label: "On sale", to: { ...query, sale: false } });
  const title = query.q ? `Results for “${query.q}”` : query.sale && !cat ? "Sale" : cat?.name ?? "All products";
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Home" }, ...(cat ? [{ href: "/shop", label: "Shop" }, { label: cat.name }] : [{ label: "Shop" }])]} />
      <section className="section-sm"><div className="container">
        <div className="mb-3"><h1 className="h1">{title}</h1><p className="muted mt-1">{cat?.description ?? "Live availability on every size and colour."}</p></div>
        {ctx.fxMessage && <div className="mb-3"><Note kind="warn">Prices are shown in PKR because the GBP exchange rate is unavailable right now. {ctx.fxMessage}</Note></div>}
        <div className="shop-layout">
          <FilterPanel query={query} categories={categories} facets={facets} symbol={symbol} resultCount={products.length} />
          <div>
            <div className="toolbar"><p className="sm muted" aria-live="polite">{products.length} product{products.length === 1 ? "" : "s"} · prices in {ctx.currency}</p><SortSelect query={query} /></div>
            {chips.length > 0 && <div className="active-filters">{chips.map((c, i) => <Link key={i} href={buildUrl(c.to) as any} className="chip on" scroll={false}>{c.label} <X size={13} aria-label="remove filter" /></Link>)}</div>}
            {products.length === 0
              ? <Empty icon={<SearchX size={44} />} title="Nothing matches those filters" action={<Link href="/shop" className="btn btn-dark">Clear all filters</Link>}>Try removing a filter, or search for something different.</Empty>
              : <ProductGrid products={products} />}
          </div>
        </div>
      </div></section>
    </>
  );
}
void fmt;
