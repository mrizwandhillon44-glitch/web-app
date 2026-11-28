import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { maybeSweep } from "@/lib/orders";
/** Polled by the staff layout: new-order alerts (A10) and low-stock alerts (A12). */
export const GET = route(async (req) => {
  await requireRole("order_handler", "warehouse");
  await maybeSweep();
  const d = await db();
  const since = new URL(req.url).searchParams.get("since");
  const awaiting = (await d.query<any>(`select count(*)::int n from orders where status = 'awaiting_confirmation'`)).rows[0].n;
  const unread = (await d.query<any>(`select count(*)::int n from notifications where audience = 'staff' and read_at is null`)).rows[0].n;
  const fresh = (await d.query<any>(
    `select id, subject, body, order_no, created_at from notifications where audience = 'staff' and read_at is null ${since ? "and created_at > $1" : "and created_at > now() - interval '2 minutes'"} order by created_at desc limit 5`,
    since ? [since] : [])).rows;
  return { awaiting, unread, fresh, now: new Date().toISOString() };
});
export const POST = route(async () => {
  await requireRole("order_handler", "warehouse");
  const d = await db();
  await d.query(`update notifications set read_at = now() where audience = 'staff' and read_at is null`);
  return { ok: true };
});
