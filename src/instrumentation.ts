/**
 * Runs once when the server starts. If an Unsplash/Pexels key is configured (UNSPLASH_ACCESS_KEY / PEXELS_API_KEY in .env.local),
 * the storefront photos and any product without a photo are downloaded in the background into public/products.
 * Turn off with AUTO_PHOTOS=off. Never blocks or crashes the server.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.VERCEL) return; // serverless: no persistent disk, nothing to download
  const { ensurePhotos } = await import('./lib/photoFetch');
  setTimeout(() => { try { ensurePhotos(); } catch { /* ignore */ } }, 3000);
}
