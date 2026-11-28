# Maison Sole — E-commerce platform (Next.js + PostgreSQL/Supabase)

Unit 22: Application Development · Business application for Maison Sole (Pakistan & UK).

> **Name note:** the application brand is **Maison Sole** (logo: an "m" made of two arches). The Unit 22 brief calls its fictional client "Metro Shoes"; the order-number format `MS-YYYYMMDD-NNNN` and product codes `MS-…` required by the brief are kept, and conveniently match the new initials. Demo e-mails now use `@maisonsole.pk`. **If you ran an older version in the same folder, delete the `.data` folder once so the database is re-created with the new names.**

A complete web application with the three connected parts required by the brief:

1. **Customer storefront** – browse, search & filter, variants, live stock, cart, promo codes, checkout in **PKR or GBP**, order tracking, returns, wishlist, recommendations.
2. **Back office** – new-order alerts, confirmation by phone/email/SMS with a contact log, amendments, the full order lifecycle (picking → dispatch → delivery, failed deliveries, cancellations, returns), role-based access.
3. **Live inventory** – one stock record per variant shared by website and tills (`available = on hand − reserved`), low-stock alerts, reorder report, full stock history.

---

## 1. Quick start (2 minutes, no database setup)

Requires **Node.js 20.9 or newer**.

```bash
npm install
npm run dev          # http://localhost:3000
```

On first start the app creates an embedded PostgreSQL database in `./.data` and loads demo data
(36 products, 225 stock records, ~50 historical orders). To reset: `npm run db:reset`.

### Demo accounts (testing logins)

These accounts are **not shown anywhere on the website** - type the email and password into the normal `/login` page.

| Role | Email | Password |
|---|---|---|
| Customer (Silver tier, Pakistan) | ayesha@example.com | Customer@123 |
| Customer (Gold tier, Pakistan) | sana@example.com | Customer@123 |
| Customer (UK, GBP) | emma@example.co.uk | Customer@123 |
| Order Handler | handler@maisonsole.pk | Handler@123 |
| Warehouse / Dispatch | warehouse@maisonsole.pk | Warehouse@123 |
| Administrator | admin@maisonsole.pk | Admin@12345 |

Staff sign in at the same `/login` page and land on `/admin`.

### Try the three journeys from the brief

* **Customer:** browse `/shop` → pick a size (variant) → add to bag → apply `WELCOME10` → sign in → checkout (card `4242 4242 4242 4242`, any future expiry, any CVC) → `/track-order`.
* **Back office:** sign in as `handler@…` → *Orders* → open an *Awaiting confirmation* order → record the call → **Confirmed**. Then as `warehouse@…`: *Start picking* → tick items → print documents → dispatch → out for delivery → delivered. Cancel one order and process one return.
* **Live stock:** open a product in one tab and place/cancel/confirm orders in another – availability updates within ~15 seconds. *Inventory → Receive / POS / adjust* records supplier deliveries and in-store sales.

Test promo codes: `WELCOME10` (10%, min Rs 3,000), `FLAT500`, `SHOES15`, `ONEUSE` (single use), `SUMMER20` (expired – shows the rejection message).
Test cards: `4242 4242 4242 4242` approved · `4000 0000 0000 0002` declined · `4000 0000 0000 9995` insufficient funds.

---

## 2. Using Supabase (the assigned database)

The app talks to PostgreSQL directly with a server-side connection string, so Supabase works with no code changes.

1. Create a Supabase project. *Project Settings → Database → Connection string* → copy the **URI** (the transaction pooler is fine).
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL=` to that URI (replace `[YOUR-PASSWORD]`).
3. Create the schema and demo data: `npm run db:setup` (or paste `db/schema.sql` into the Supabase SQL editor and start the app – it seeds itself on first request).
4. `npm run dev`.

All tables have **row level security enabled with no policies**, so they cannot be reached through Supabase's public anon key; only this server (connection string) can read/write them. Never put the connection string in client code or a `NEXT_PUBLIC_` variable.

> **Honest note:** the SQL and the pg driver path are tested against a real PostgreSQL engine (PGlite). I could not test against a live Supabase project from my environment, so please run steps 1–4 once and tell me if anything differs.

---

## 3. Production build

```bash
cp .env.example .env.local     # then edit it
npm run build
npm start
```

`npm start` **refuses to run without a real `SESSION_SECRET`** (32+ random characters; `openssl rand -base64 48`). This is deliberate – a default secret would let anyone forge a login cookie.
Set `DEV_SHOW_LINKS=false` in production so verification / reset links are only sent by email, not shown on screen, and change `POS_API_KEY` / `CRON_SECRET`.

Scheduled job: `GET /api/cron/sweep` (header `Authorization: Bearer $CRON_SECRET`) cancels unconfirmed / unpaid orders and refreshes the exchange rate. `vercel.json` schedules it every 15 minutes on Vercel (check your plan's cron limits). The app *also* sweeps whenever staff pages or the alert poll load, so automatic cancellation never depends on the scheduler alone.

---

### Logo
New monogram logo (rounded "M" over a terracotta sole curve) + two-weight wordmark: `src/components/Logo.tsx` (header, footer, mobile menu, admin sidebar, login panel), browser icon `src/app/icon.svg`, and files `public/logo.svg` / `public/logo-mark.svg` to reuse in your report.

---

## 4. Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | 61 unit + integration tests (pricing, payments sandbox, FX fallback, shop URLs, photos, order lifecycle on a real PostgreSQL engine) |
| `npm run e2e` | 71-check HTTP test of a running server (`BASE_URL=http://localhost:3000`; start the server with `POS_API_KEY=change-me-pos-key` to include the POS checks) |
| `node tests/ui/crawl.cjs` | Real-browser crawl of every page (guest, customer, staff) at 390 px and 1366 px; see `tests/ui/README.md` |
| `npm run images:fetch` | **Downloads free photos for every product** (Pexels or Unsplash free API key; see below) |
| `npm run images:list` / `images:import -- photos.csv` | Product photo checklist / download from your own CSV of URLs |
| `npm run db:setup` / `db:reset` | Create/seed or wipe the database |

---

### Product photos
**Photos download automatically and appear live.** Your Unsplash key is in `.env.local`, so when you run `npm run dev` (or `npm start`) with internet, the server fetches real photos for every product that has none and saves them to `public/products` (takes about 1-2 minutes; the hero, category tiles, login panel and all 36 products swap to real photos on screen as they arrive, no reload needed; the console prints `[photos] downloaded photos ...`). Turn off with `AUTO_PHOTOS=off`. You can also run it by hand: double-click `get-photos.bat` or `npm run images:fetch`. Details and alternatives:

**One command to give every product a real photo** (needs internet and a free key from <https://www.pexels.com/api/>):

    # Windows PowerShell
    $env:PEXELS_API_KEY="your-key"; npm run images:fetch
    # macOS / Linux
    PEXELS_API_KEY=your-key npm run images:fetch

It saves `public/products/<CODE>.jpg` (+ `-2`, `-3` for the gallery), writes `public/products/CREDITS.md`, and the shop uses them straight away. Use `-- --dry-run` to preview the search terms, `-- --provider unsplash` with `UNSPLASH_ACCESS_KEY` for Unsplash, `-- --force` to replace existing files. Results are automatic searches, so glance over the shop and swap any that look wrong with your own file of the same name.

Every product shows, in order: the **Photo URL** set in Admin > Products, a file in `public/products/<CODE>.jpg` (see `public/products/README.md`), the photos from the original prototype (heels, sneakers, tote and shoulder bags), then an automatic **real photo matched to the product type** (hand-picked free Pexels photos of that kind of item, loaded in the browser, no key needed; same product = same photo). If one photo fails to load, the next photo of that same type is tried; only with no internet at all is a plain grey placeholder shown. For exact matching photos run the Unsplash/Pexels download or add your own files. **There are no drawn/SVG illustrations anywhere.** Set `PRODUCT_PHOTOS=off` to switch the built-in prototype photos off, or `NEXT_PUBLIC_PHOTO_CDN_BASE` to load the automatic photos from another host.

**Unsplash limit:** a demo Unsplash app allows 50 API requests per hour. The automatic download therefore uses one photo per product and one search per product type, pauses when the limit is reached (the page shows a small note in development) and continues about an hour later. Your own photos in `public/products/` always win.

---

## 5. Documentation

| File | Contents |
|---|---|
| `docs/USER_GUIDE.md` | Step-by-step guide for customers and each staff role |
| `docs/VERCEL_DEPLOYMENT.md` | Step-by-step free deployment plan (Vercel + Supabase) |
| `docs/INSTALLATION.md` | Detailed install, Supabase and deployment guide, troubleshooting |
| `docs/TECHNICAL.md` | Architecture, database diagram, business-rule → code map (Annexe A1–A16), API list, security, limitations |
| `docs/TEST_PLAN.md` | Test strategy, cases, and the actual results |
| `docs/FRONTEND_FIXES.md` | What was wrong in the original HTML prototype and how it was fixed |

---

## 6. What is simulated (be upfront in your report)

* **Email & SMS** are written to the `notifications` table and shown in *Admin → Notifications*; they are not delivered. Plug a provider into `src/lib/notify.ts`.
* **Card payments** use a built-in *sandbox* gateway (`src/lib/payments.ts`): the number is validated and discarded, only a signed token + last four digits are stored. For production use a real gateway (e.g. Stripe Elements) so card data never reaches this server.
* **Exchange rate** is fetched from a free live API (`FX_API_URL`); fallback rules (24 h refresh, 72 h limit, UK checkout disabled) are tested, but the live fetch itself could not be exercised offline. Admins can set a rate manually.
* **Store credit** from sale-item returns is recorded on the account; redeeming it at checkout is not built.
* **Store POS** integration is an API (`POST /api/pos/sale`, header `x-api-key`) plus an admin form that simulates a till.
* **Accessibility:** colour contrast checked to WCAG AA, keyboard focus, labels, skip link, reduced-motion – but no automated axe/Lighthouse audit has been run.

## 7. AI-use disclosure

Your assignment brief requires you to declare any AI assistance in the AI Usage Disclosure table and to be able to explain the work as your own. Complete that table honestly before submitting.


## Performance
The app is tuned for serverless hosting: pages reuse one session/price lookup per request, rules and the exchange rate are cached briefly, independent queries run in parallel, and `vercel.json` places the functions in the Mumbai region next to the Supabase database. See `docs/CHANGELOG.md` (1.8.0) and `docs/VERCEL_DEPLOYMENT.md` (Speed).
