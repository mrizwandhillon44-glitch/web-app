import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { listPromos, savePromo } from "@/lib/adminSettings";
export const GET = route(async () => { await requireRole("order_handler"); return { promos: await listPromos() }; });
export const POST = route(async (req) => { await savePromo(await requireRole("order_handler"), null, await json(req)); return { ok: true }; });
