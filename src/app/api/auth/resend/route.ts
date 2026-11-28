import { route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sendVerification } from "@/lib/account";
export const POST = route(async () => {
  const u = await requireUser();
  if (u.emailVerified) return { ok: true, message: "Your email is already verified." };
  const link = await sendVerification(u.id, u.email, u.fullName);
  return { ok: true, message: "We sent a new verification link to your email.", devLink: process.env.DEV_SHOW_LINKS !== "false" ? link : undefined };
});
