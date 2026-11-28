import { route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listCustomerOrders, maybeSweep } from "@/lib/orders";
export const GET = route(async () => { const u = await requireUser(); await maybeSweep(); return { orders: await listCustomerOrders(u.id) }; });
