import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { markDocumentsPrinted } from "@/lib/orders";
export const POST = route(async (_req, { params }) => { const u = await requireRole("warehouse"); await markDocumentsPrinted(u, (await params).orderNo); return { ok: true }; });
