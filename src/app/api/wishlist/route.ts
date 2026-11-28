import { route, json, bad } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { toggleWishlist, wishlistIds } from '@/lib/account';
export const GET = route(async () => ({ ids: await wishlistIds((await requireUser()).id) }));
export const POST = route(async (req) => {
  const u = await requireUser();
  const { productId, on } = await json(req);
  if (!Number.isInteger(productId)) throw bad('Invalid product');
  await toggleWishlist(u.id, productId, on !== false);
  return { ids: await wishlistIds(u.id) };
});
