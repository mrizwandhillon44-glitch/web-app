import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { updateUser } from "@/lib/adminSettings";
export const PUT = route(async (req, { params }) => { await updateUser(await requireRole("order_handler"), Number((await params).id), await json(req)); return { ok: true }; });
