import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { markPaymentReceived } from "@/lib/orders";
export const POST = route(async (_req, { params }) => { const u = await requireRole("order_handler"); await markPaymentReceived(u, (await params).orderNo); return { ok: true }; });
