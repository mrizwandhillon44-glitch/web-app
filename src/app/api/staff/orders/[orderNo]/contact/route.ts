import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { recordContact } from "@/lib/orders";
export const POST = route(async (req, { params }) => {
  const u = await requireRole("order_handler");
  const b = await json(req);
  if (!["phone", "email", "sms"].includes(b.method)) throw bad("Choose how you contacted the customer", { method: "Required" });
  if (!["confirmed", "amended", "cancelled_by_customer", "no_response"].includes(b.outcome)) throw bad("Choose an outcome", { outcome: "Required" });
  await recordContact(u, (await params).orderNo, { method: b.method, outcome: b.outcome, notes: String(b.notes ?? "").slice(0, 500), amend: b.amend });
  return { ok: true };
});
