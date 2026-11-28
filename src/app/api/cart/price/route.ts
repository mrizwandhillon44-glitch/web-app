import { cookies } from "next/headers";
import { route, json } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { buildCart } from "@/lib/cart";
/** Prices a cart that lives in the browser (guests) - stock, price changes and promo are checked live. */
export const POST = route(async (req) => {
  const b = await json(req);
  const u = await getSession();
  const jar = await cookies();
  const country = u && u.role === "customer" ? u.region : jar.get("ms_cur")?.value === "GBP" ? "UK" : "PK";
  const items = Array.isArray(b.items) ? b.items.slice(0, 50).map((i: any) => ({ variantId: Number(i.variantId), qty: Math.max(1, Math.floor(Number(i.qty) || 1)), priceSeenPkr: i.priceSeenPkr ?? null })).filter((i: any) => Number.isInteger(i.variantId) && i.variantId > 0) : [];
  return { view: await buildCart(items, { country, userId: u?.role === "customer" ? u.id : null, promoCode: b.promo || null }) };
});
