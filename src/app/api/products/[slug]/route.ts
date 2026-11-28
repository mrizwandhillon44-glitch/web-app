import { route, notFound } from "@/lib/api";
import { getPriceCtx, getProduct } from "@/lib/catalogue";
/** Public product detail with live variant availability (used by the storefront, POS tools and tests). */
export const GET = route(async (_req, { params }) => {
  const p = await getProduct((await params).slug, await getPriceCtx());
  if (!p) throw notFound("Product not found");
  return { product: p };
});
