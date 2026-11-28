# Changelog

## 1.8.0 - Speed (no behaviour changes)
- Function region: `vercel.json` now pins the serverless functions to **bom1 (Mumbai)**, next to the Supabase project (`ap-south-1`). Before, functions ran in the US default region, so every database query crossed the world (about 200 ms each).
- Fewer database round trips per page: home 8 -> 3 queries (guest), product page 8 -> 2, shop page 9 -> 6 (and run in parallel); signed-in pages 14 -> 6.
  Rules and the exchange rate are cached for a few seconds per server instance (cleared when an administrator saves them); the session, price context and product are looked up once per page render; the colours/sizes of listed products come back with the product query; independent queries run together; the cart expiry delete and read are one statement.
- New indexes (applied once on first start, also in `db/schema.sql`): `order_items(product_id)` (used by the best-seller count on every listing), `variants(product_id, status)`, `cart_items(user_id, updated_at)`, `wishlist(user_id)`, `products(status, created_at)`.
- Removed the silent photo-sync client component and the start-up photo job on Vercel; product photo files are cached for 1 hour.
- Connection pool: idle connections are released after 20 s and TCP keep-alive is on. Optional env vars: `DB_POOL_MAX`, `RULES_CACHE_MS`, `FX_CACHE_MS` (0 = off).
- Measured with a simulated 100 ms database latency: home 0.45 s -> 0.14 s, shop 0.62 s -> 0.23 s, product 0.42 s -> 0.22 s. Rendered pages are identical; 63 unit tests and 69 end-to-end checks pass.

## 1.7.1
* `npm run db:setup` / `db:reset` now read `DATABASE_URL` from `.env.local`, so a Supabase database can be prepared with one command. Vercel plan updated.

## 1.7.0
* Added `docs/VERCEL_DEPLOYMENT.md` (free end-to-end deployment plan). `vercel.json` cron changed to daily (Hobby plan limit); `.env.example` documents `AUTO_PHOTOS`, `LOG_DIR` and why `DEV_SHOW_LINKS` stays true without an email provider.

## 1.6.4
* **Automatic photos are now always on-topic.** The random general-photo fallback (which showed e.g. a truck on a sunglasses page) is removed. Each product type has a hand-picked list of Pexels photos of that kind of item (`src/lib/photoUrls.ts`); a failing photo falls through to another photo of the same type.

## 1.6.3
* Removed the "Student project · Unit 22" text from the footer and the on-screen photo-download note (messages now go to the server console only). A 403 from Unsplash is treated as the hourly limit and retried after about an hour.

## 1.6.2
* **Blank grey product cards fixed.** Each card now tries several real-photo sources in turn (superseded in 1.6.4 by on-topic Pexels photos per product type) and skips a source that is slow or blocked after 7 seconds, so a card is only blank if the browser has no internet at all.

## 1.6.1
* **Demo accounts are no longer shown on the login page.** Logins and passwords are listed only in README > Demo accounts; type them in manually.

## 1.6.0 - real photos only

### Changed
* **All drawn / SVG product illustrations removed** (`ProductArt` deleted). Products, category tiles, hero, login panel, cart and search thumbnails always show a real photograph: your admin URL / `public/products` file / downloaded Unsplash photo first, then an automatic keyword-matched real photo, then (only if everything fails) a neutral grey placeholder.
* **Unsplash download no longer runs out of quota** (50 requests/hour): 1 photo per product, one search per product type, download reports sent last and only while quota remains, automatic retry about an hour after a rate-limit stop. A small development note explains if the download is paused.
* Tests: 63 unit/integration, 71 e2e, 146-page crawl with 0 problems.

## 1.1.0 - fixes after first run on Windows / Next.js dev

### Fixed
* **`/shop` crashed** with *"Attempted to call buildUrl() from the server but buildUrl is on the client"* whenever a filter chip existed (`?sale=1`, `?q=`, `?sub=`, `?sizes=` ...). `buildUrl` and `ShopQuery` now live in `src/lib/shopQuery.ts` (no `"use client"`), imported by both the page and the filter panel. Regression tests: `tests/regressions.test.ts`, e2e section 1b, browser crawl.
* **Checkout looked broken for new customers**: the Pay button was disabled with only a small banner, and verifying the email meant leaving checkout. Now one click on **Verify now** verifies in place (demo mode), the page notices verification done elsewhere, and a line under the button says exactly why it is disabled.
* **Slow GBP pages when the live exchange-rate API is blocked**: every render waited up to 4 s and wrote a new warning. A failed fetch is now not retried for 5 minutes (the stored rate keeps being used for 72 h as required by A4). Admins can always set a rate in Admin > Settings.
* **Sideways shift on phones** (content cropped on one side): `html` and `body` now use `overflow-x: clip`, so the page cannot be scrolled horizontally.
* **Next.js dev badge** ("N" button and route/bundler popup) covered the mobile bottom navigation; hidden with `devIndicators: false`. `next dev` also no longer writes an `AGENTS.md` file into the project (`agentRules: false`).
* Vitest config renamed to `vitest.config.mts` (removes a warning). POS checks in the e2e script now report "skipped" instead of failing when `POS_API_KEY` is not set.

### Added
* **Real product photos** (see README > Product photos): admin URL > `public/products/<CODE>.jpg` > prototype photos > illustration, with automatic fallback, a gallery of up to 3 views, `npm run images:list` and `npm run images:import`.
* Browser tests in `tests/ui` (Playwright) and 12 new automated tests (61 total, e2e 71).

## 1.2.0
* `npm run images:fetch`: one command downloads free-to-use photos (Pexels or Unsplash API key) for every product, with credits file; existing photos are kept unless `--force`.

## 1.3.0
* Photos load automatically: with `UNSPLASH_ACCESS_KEY` (or `PEXELS_API_KEY`) set, the server downloads photos for products without one at startup (`src/instrumentation.ts`, `src/lib/photoFetch.ts`). Photos are served through `/api/photo/<file>` so they appear immediately, in dev and production, without a restart.

## 1.4.0
* **Logo:** new modern logo (monogram + wordmark) in the header, footer, mobile menu, admin sidebar and login panel; favicon; `public/logo.svg`.
* **Header alignment on wide screens:** links are centred and the search/account/bag icons sit at the right edge (the links' `<nav>` wrapper did not stretch, so everything clumped left).
* **Real photos everywhere:** home hero, the three category tiles, the login panel and header search results now use photos (downloaded storefront images `site-*.jpg`, with illustration fallback), in addition to the 36 product photos.
* **Live photo sync:** `/api/photos/status` reports progress and `PhotoSync` refreshes the page data as photos arrive, so they show up without reloading.

## 1.5.0 - rebrand
* Application renamed to **Maison Sole** everywhere (UI, page titles, emails, bank-transfer text, documents, package name). New logo: lowercase "m" of two arches (white + terracotta) with a two-weight wordmark; new favicon and `public/logo.svg` / `logo-mark.svg`.
* Order numbers (`MS-YYYYMMDD-NNNN`) and product codes (`MS-…`) are unchanged because the brief requires that format.
* Demo accounts moved to `@maisonsole.pk`. Delete the old `.data` folder if you ran a previous version in the same directory.
