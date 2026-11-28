import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { receiveReturn, refundReturn, rejectReturn } from "@/lib/orders";
export const POST = route(async (req, { params }) => {
  const u = await requireRole("order_handler", "warehouse");
  const id = Number((await params).id);
  const b = await json(req);
  if (b.action === "receive") {
    await receiveReturn(u, id, (Array.isArray(b.conditions) ? b.conditions : []).map((c: any) => ({ returnItemId: Number(c.returnItemId), condition: c.condition === "resellable" ? "resellable" : "damaged" })));
  } else if (b.action === "refund") await refundReturn(u, id);
  else if (b.action === "reject") await rejectReturn(u, id, String(b.note ?? ""));
  else throw bad("Unknown action");
  return { ok: true };
});
