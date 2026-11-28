import { route, json, bad } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { addToServerCart, buildCart, getServerCart, setServerCartQty, syncServerCart } from "@/lib/cart";

async function view(userId: number, region: "PK" | "UK", promo?: string | null) {
  const items = await getServerCart(userId);
  const v = await buildCart(items, { country: region, userId, promoCode: promo });
  await syncServerCart(userId, v, items.map((i) => i.variantId));
  return v;
}
export const GET = route(async (req) => {
  const u = await requireUser();
  return { view: await view(u.id, u.region, new URL(req.url).searchParams.get("promo")) };
});
export const POST = route(async (req) => {
  const u = await requireUser();
  const b = await json(req);
  const variantId = Number(b.variantId);
  if (!Number.isInteger(variantId) || variantId < 1) throw bad("Choose a size and colour first");
  if (b.op === "add") await addToServerCart(u.id, variantId, Math.max(1, Math.floor(Number(b.qty) || 1)));
  else if (b.op === "set") await setServerCartQty(u.id, variantId, Math.floor(Number(b.qty) || 0));
  else if (b.op === "remove") await setServerCartQty(u.id, variantId, 0);
  else throw bad("Unknown cart action");
  return { view: await view(u.id, u.region, b.promo) };
});
