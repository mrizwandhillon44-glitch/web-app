import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createStaff } from "@/lib/adminSettings";
export const POST = route(async (req) => { await createStaff(await requireRole("order_handler"), await json(req)); return { ok: true }; });
