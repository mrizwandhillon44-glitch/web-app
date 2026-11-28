import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { refreshRate, setManualRate } from "@/lib/adminSettings";
export const POST = route(async (req) => {
  const u = await requireRole("order_handler"); const b = await json(req);
  if (b.action === "manual") { await setManualRate(u, Number(b.rate)); return { ok: true }; }
  if (b.action === "refresh") { const r = await refreshRate(u); return { ok: r.usable, rate: r.rate, source: r.source, stale: r.stale, message: r.message }; }
  throw bad("Unknown action");
});
