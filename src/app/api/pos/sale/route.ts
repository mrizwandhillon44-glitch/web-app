import { route, json, HttpError } from "@/lib/api";
import { posSale, POS_ACTOR } from "@/lib/inventory";
/** Store POS integration (A12): the till posts completed sales here so the website stock is always current. Header: x-api-key. */
export const POST = route(async (req) => {
  const key = process.env.POS_API_KEY;
  if (!key) throw new HttpError(503, "POS integration is not configured (set POS_API_KEY).");
  if (req.headers.get("x-api-key") !== key) throw new HttpError(401, "Invalid API key");
  const b = await json(req);
  const store = String(b.store ?? "Store").slice(0, 40);
  const lines = (Array.isArray(b.items) ? b.items : []).map((i: any) => ({ sku: i.sku ? String(i.sku) : undefined, variantId: i.variantId ? Number(i.variantId) : undefined, qty: Math.floor(Number(i.qty)) }));
  if (!lines.length) throw new HttpError(422, "No items supplied");
  return { ok: true, stock: await posSale(POS_ACTOR(store), lines, store) };
}, { skipOrigin: true });
