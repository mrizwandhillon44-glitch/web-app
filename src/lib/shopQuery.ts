// Shared (server + client safe) helpers for the /shop query string.
// Keep this file free of "use client" so server components can call buildUrl().
export interface ShopQuery { category?: string; sub?: string; q?: string; sizes: string[]; colours: string[]; min?: string; max?: string; stock?: boolean; sale?: boolean; sort: string }

export function buildUrl(q: ShopQuery): string {
  const p = new URLSearchParams();
  if (q.category) p.set("category", q.category);
  if (q.sub) p.set("sub", q.sub);
  if (q.q) p.set("q", q.q);
  if (q.sizes.length) p.set("sizes", q.sizes.join(","));
  if (q.colours.length) p.set("colours", q.colours.join(","));
  if (q.min) p.set("min", q.min);
  if (q.max) p.set("max", q.max);
  if (q.stock) p.set("stock", "1");
  if (q.sale) p.set("sale", "1");
  if (q.sort && q.sort !== "new") p.set("sort", q.sort);
  const s = p.toString();
  return `/shop${s ? `?${s}` : ""}`;
}
