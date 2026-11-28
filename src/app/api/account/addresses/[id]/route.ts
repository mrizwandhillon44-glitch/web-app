import { route, json, bad } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { saveAddress, deleteAddress } from "@/lib/account";
export const PUT = route(async (req, { params }) => { const u = await requireUser(); const id = Number((await params).id); if (!id) throw bad("Invalid address"); return saveAddress(u.id, id, await json(req)); });
export const DELETE = route(async (_req, { params }) => { const u = await requireUser(); await deleteAddress(u.id, Number((await params).id)); return { ok: true }; });
