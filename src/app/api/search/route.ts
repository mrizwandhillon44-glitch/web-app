import { route } from "@/lib/api";
import { getPriceCtx, searchSuggest } from "@/lib/catalogue";
export const GET = route(async (req) => {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const ctx = await getPriceCtx();
  const items = await searchSuggest(q, ctx);
  return { currency: ctx.currency, items: items.map((p) => ({ id: p.id, slug: p.slug, name: p.name, category: p.categoryName, sub: p.subName, price: p.sale ?? p.price, available: p.available, colour: p.colours[0]?.hex ?? "#999", subSlug: p.subSlug, imageUrl: p.imageUrl })) };
});
