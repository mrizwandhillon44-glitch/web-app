import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { mergeGuestCart } from "@/lib/cart";
export const POST = route(async (req) => {
  const u = await requireUser();
  const b = await json(req);
  if (Array.isArray(b.items)) await mergeGuestCart(u.id, b.items);
  return { ok: true };
});
