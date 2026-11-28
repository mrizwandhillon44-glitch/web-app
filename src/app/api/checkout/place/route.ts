import { route, json, bad } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { placeOrder } from "@/lib/orders";
export const POST = route(async (req) => {
  const u = await requireUser();
  if (u.role !== "customer") throw bad("Staff accounts cannot place customer orders");
  const b = await json(req);
  if (!["card", "cod", "bank_transfer"].includes(b.paymentMethod)) throw bad("Choose a payment method", { payment: "Choose a payment method" });
  return placeOrder(u, { sessionId: String(b.sessionId ?? ""), addressId: Number(b.addressId), paymentMethod: b.paymentMethod, cardToken: b.cardToken, promoCode: b.promo || null });
});
