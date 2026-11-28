import { route } from "@/lib/api";
import { availabilityFor, availabilityByProduct } from "@/lib/catalogue";
const ids = (s: string | null) => (s ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
export const GET = route(async (req) => {
  const u = new URL(req.url);
  return { variants: await availabilityFor(ids(u.searchParams.get("v"))), products: await availabilityByProduct(ids(u.searchParams.get("p"))), at: new Date().toISOString() };
});
