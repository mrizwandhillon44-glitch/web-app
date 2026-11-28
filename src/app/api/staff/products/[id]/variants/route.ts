import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { addVariant } from "@/lib/adminCatalog";
export const POST = route(async (req, { params }) => { await addVariant(await requireRole("order_handler"), Number((await params).id), await json(req)); return { ok: true }; });
