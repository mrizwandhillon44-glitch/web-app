import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { deletePromo, savePromo } from "@/lib/adminSettings";
export const PUT = route(async (req, { params }) => { await savePromo(await requireRole("order_handler"), Number((await params).id), await json(req)); return { ok: true }; });
export const DELETE = route(async (_req, { params }) => deletePromo(await requireRole("order_handler"), Number((await params).id)));
