import { route, json } from "@/lib/api";
import { registerUser } from "@/lib/account";
import { startSession } from "@/lib/auth";
import { mergeGuestCart } from "@/lib/cart";

export const POST = route(async (req) => {
  const body = await json(req);
  const { id, devLink } = await registerUser(body);
  await startSession(id);
  if (Array.isArray(body.guestCart)) await mergeGuestCart(id, body.guestCart);
  return { ok: true, devLink };
});
