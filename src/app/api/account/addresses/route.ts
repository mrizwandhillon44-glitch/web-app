import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listAddresses, saveAddress } from "@/lib/account";
export const GET = route(async () => ({ addresses: await listAddresses((await requireUser()).id) }));
export const POST = route(async (req) => { const u = await requireUser(); return saveAddress(u.id, null, await json(req)); });
