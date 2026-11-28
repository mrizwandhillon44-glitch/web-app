import { route, json } from "@/lib/api";
import { logError } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { limited } from "@/lib/ratelimit";
/** Receives diagnostics from the browser (error boundary / failed requests) and stores them with all other logs. */
export const POST = route(async (req) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (limited("log:" + ip, 30, 60_000)) return { ok: false };
  const b = await json(req);
  let userId: number | null = null;
  try { userId = (await getSession())?.id ?? null; } catch { /* ignore */ }
  const ref = await logError(Object.assign(new Error(String(b.message ?? "Client error").slice(0, 500)), { stack: String(b.stack ?? "").slice(0, 4000) }),
    { source: "client", route: String(b.route ?? "").slice(0, 200), userId, context: typeof b.context === "object" ? b.context : undefined });
  return { ok: true, ref };
});
