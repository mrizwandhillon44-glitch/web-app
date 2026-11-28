import { route, json } from "@/lib/api";
import { verifyEmail } from "@/lib/account";
export const POST = route(async (req) => {
  const { token } = await json(req);
  await verifyEmail(String(token ?? ""));
  return { ok: true };
});
