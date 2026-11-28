import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { updateProfile } from "@/lib/account";
export const PATCH = route(async (req) => { const u = await requireUser(); await updateProfile(u, await json(req)); return { ok: true }; });
