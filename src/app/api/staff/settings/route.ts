import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { updateRules } from "@/lib/adminSettings";
import { getRules } from "@/lib/rules";
export const GET = route(async () => { await requireRole("order_handler"); return { rules: await getRules() }; });
export const PUT = route(async (req) => ({ rules: await updateRules(await requireRole("order_handler"), await json(req)) }));
