import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { advanceOrder } from "@/lib/orders";
import { STATUS_LABEL } from "@/lib/orderFlow";
export const POST = route(async (req, { params }) => {
  const u = await requireRole("order_handler", "warehouse");
  const b = await json(req);
  if (!(b.to in STATUS_LABEL)) throw bad("Unknown order stage");
  await advanceOrder(u, (await params).orderNo, { to: b.to, courier: b.courier, trackingNo: b.trackingNo, reason: b.reason, cashCollected: !!b.cashCollected });
  return { ok: true };
});
