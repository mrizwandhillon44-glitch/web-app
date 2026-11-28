import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cancelByCustomer } from "@/lib/orders";
export const POST = route(async (req, { params }) => {
  const u = await requireUser();
  const b = await json(req);
  await cancelByCustomer(u, (await params).orderNo, String(b.reason ?? "").slice(0, 300));
  return { ok: true };
});
