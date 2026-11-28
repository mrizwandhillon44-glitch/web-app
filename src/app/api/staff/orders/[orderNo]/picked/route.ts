import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { togglePicked } from "@/lib/orders";
export const POST = route(async (req, { params }) => {
  const u = await requireRole("warehouse");
  const b = await json(req);
  if (!Number.isInteger(b.itemId)) throw bad("Invalid item");
  await togglePicked(u, (await params).orderNo, b.itemId, !!b.picked);
  return { ok: true };
});
