import { route, json } from "@/lib/api";
import { requestPasswordReset } from "@/lib/account";
export const POST = route(async (req) => {
  const { email } = await json(req);
  const { devLink } = await requestPasswordReset(String(email ?? ""));
  return { ok: true, message: "If that email is registered, we have sent a password-reset link. It expires in 30 minutes.", devLink };
});
