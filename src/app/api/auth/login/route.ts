import { route, json } from "@/lib/api";
import { authenticate, startSession } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { mergeGuestCart } from "@/lib/cart";

export const POST = route(async (req) => {
  const body = await json(req);
  const v = loginSchema.parse(body);
  const user = await authenticate(v.email, v.password);
  await startSession(user.id);
  if (Array.isArray(body.guestCart) && user.role === "customer") await mergeGuestCart(user.id, body.guestCart); // A2: guest cart merged on login
  return { user: { id: user.id, fullName: user.fullName, role: user.role, region: user.region, emailVerified: user.emailVerified } };
});
