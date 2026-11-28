import { route, forbidden } from "@/lib/api";
import { sweepOrders } from "@/lib/orders";
import { getRate } from "@/lib/fx";
function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const h = req.headers.get("authorization") ?? req.headers.get("x-cron-secret") ?? "";
  return h === `Bearer ${secret}` || h === secret;
}
/** Run every 15 minutes: auto-cancel unconfirmed / unpaid orders and refresh the exchange rate. */
const run = async (req: Request) => {
  if (!authorised(req)) throw forbidden("Invalid cron secret");
  const r = await sweepOrders();
  const fx = await getRate();
  return { ...r, rate: fx.rate, rateSource: fx.source, rateStale: fx.stale };
};
export const GET = route(run, { skipOrigin: true });
export const POST = route(run, { skipOrigin: true });
