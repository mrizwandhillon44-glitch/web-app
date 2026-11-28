/**
 * Real, on-topic photos for products that have no photo of their own yet (client + server safe).
 * Each product type (heels, sandals, tote bags, wallets, belts ...) has a hand-picked list of free-to-use Pexels photographs of that
 * kind of item, loaded straight from the Pexels image CDN (no API key, no sign-up). A product always gets the same photo; if one fails
 * to load the next photo of the SAME type is tried - nothing unrelated (no random landscapes, vehicles ...) is ever shown.
 * Replace any of them with your own file in public/products/<CODE>.jpg, a Photo URL in Admin > Products, or the Unsplash/Pexels download.
 * Override the CDN host with NEXT_PUBLIC_PHOTO_CDN_BASE (default https://images.pexels.com). Credits: public/products/README.md.
 */
const CDN = process.env.NEXT_PUBLIC_PHOTO_CDN_BASE || 'https://images.pexels.com';

/** Pexels photo ids per product type (each id was matched to a photo titled as that item). */
export const PHOTO_IDS: Record<string, number[]> = {
  heels: [134064, 508, 31450737, 27248250],
  flats: [4216526, 3587324, 10628883, 8935909, 10628969],
  sandals: [8927666, 1360146, 8788622, 8933063, 31450737],
  sneakers: [9660927, 10726876, 3217370, 2539757, 11946032, 10658185],
  boots: [6046235, 9323599, 5795496, 27298274],
  'bridal-formal': [5560, 5557, 2085527, 16999332, 2085524],
  tote: [1936848, 13525167, 2433862, 12102637],
  clutch: [978665, 4627902],
  shoulder: [19192233, 4339598, 27027325, 14472553, 22504582, 4611],
  crossbody: [1038000, 157888, 167703, 1270015, 2002717],
  backpack: [5322514, 2452345],
  wallets: [915917, 915915, 910122, 302854, 6127090],
  belts: [89783, 6654763, 34443362, 31323080, 6654768],
  sunglasses: [19269891, 7662165, 2622187, 29098550],
  scarves: [15114772, 5755798, 1448316, 1441909],
  jewellery: [28347072, 17298688, 29502314, 9649265, 7248760, 9421389, 9421379],
  'shoe-care': [19013620, 9230462],
};
/** Broad groups used when a sub-category is unknown. */
const GROUP: Record<string, string> = { shoes: 'heels', handbags: 'shoulder', accessories: 'jewellery' };

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; };
const url = (id: number, w: number) => `${CDN}/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=${w}&h=${w}`;

/** Ordered candidate photos for one product (same type only); the browser tries them in turn. */
export function photoChain(sub: string, seed: string, view = 0, w = 800): string[] {
  const ids = PHOTO_IDS[sub] ?? PHOTO_IDS[GROUP[sub] ?? 'shoulder'];
  const start = hash(seed || sub) + view;
  return Array.from({ length: Math.min(ids.length, 4) }, (_, i) => url(ids[(start + i) % ids.length], w));
}
export const keylessPhoto = (sub: string, seed: string, view = 0, w = 800): string => photoChain(sub, seed, view, w)[0];

/** Hero and login-panel photos. */
export const keylessSite = (key: 'hero' | 'auth'): string =>
  key === 'hero' ? `${CDN}/photos/134064/pexels-photo-134064.jpeg?auto=compress&cs=tinysrgb&w=1600` : `${CDN}/photos/4339598/pexels-photo-4339598.jpeg?auto=compress&cs=tinysrgb&w=900`;
