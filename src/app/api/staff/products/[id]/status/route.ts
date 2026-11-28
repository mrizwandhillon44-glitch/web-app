import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { setProductStatus } from "@/lib/adminCatalog";
export const POST = route(async (req, { params }) => { const b = await json(req); await setProductStatus(await requireRole("order_handler"), Number((await params).id), b.status); return { ok: true }; });
