import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { adjustStock, posSale, POS_ACTOR, receiveSupplierDelivery } from "@/lib/inventory";
import { staffActor } from "@/lib/orders";
export const POST = route(async (req) => {
  const u = await requireRole("warehouse");
  const b = await json(req);
  if (b.action === "adjust") return adjustStock(u, Number(b.variantId), Math.trunc(Number(b.delta)), String(b.reason ?? ""));
  if (b.action === "receive") {
    await receiveSupplierDelivery(u, (Array.isArray(b.lines) ? b.lines : []).map((l: any) => ({ variantId: Number(l.variantId), qty: Math.floor(Number(l.qty)) })), String(b.reference ?? ""));
    return { ok: true };
  }
  if (b.action === "pos") {
    const store = String(b.store ?? "Store").slice(0, 40);
    return { ok: true, stock: await posSale({ ...POS_ACTOR(store), id: u.id, label: `${staffActor(u).label} via POS form (${store})` }, [{ variantId: Number(b.variantId), qty: Math.floor(Number(b.qty)) }], store) };
  }
  throw bad("Unknown action");
});
