import { route, json } from "@/lib/api";
import { resetPassword } from "@/lib/account";
export const POST = route(async (req) => {
  const { token, password } = await json(req);
  await resetPassword(String(token ?? ""), String(password ?? ""));
  return { ok: true };
});
