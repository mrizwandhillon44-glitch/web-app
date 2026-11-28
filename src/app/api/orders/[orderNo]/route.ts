import { route, notFound } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getOrderFull } from "@/lib/orders";
export const GET = route(async (_req, { params }) => {
  const u = await requireUser();
  const o = await getOrderFull((await params).orderNo, { userId: u.id });
  if (!o) throw notFound("Order not found");
  return { order: o };
});
