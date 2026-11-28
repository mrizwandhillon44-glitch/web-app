import { route, bad } from "@/lib/api";
import { getPriceCtx, recommend } from "@/lib/catalogue";
export const GET = route(async (req) => {
  const u = new URL(req.url);
  const product = Number(u.searchParams.get("product"));
  if (!Number.isInteger(product) || product < 1) throw bad("Invalid product");
  const exclude = (u.searchParams.get("exclude") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const ctx = await getPriceCtx();
  return { items: await recommend(product, exclude, ctx) };
});
