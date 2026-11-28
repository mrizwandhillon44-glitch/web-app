import { route } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getServerCart } from "@/lib/cart";
import { wishlistIds } from "@/lib/account";

export const GET = route(async () => {
  const u = await getSession();
  if (!u) return { user: null, cartCount: 0, wishlist: [] };
  const cart = u.role === "customer" ? await getServerCart(u.id) : [];
  return {
    user: { id: u.id, fullName: u.fullName, email: u.email, role: u.role, region: u.region, emailVerified: u.emailVerified },
    cartCount: cart.reduce((a, c) => a + c.qty, 0),
    wishlist: u.role === "customer" ? await wishlistIds(u.id) : [],
  };
});
