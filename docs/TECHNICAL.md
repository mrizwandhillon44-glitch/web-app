# Technical documentation

## 1. Architecture

```
Browser (React 19 client components)  ──fetch──►  Next.js 16 App Router
  AppProvider: cart, wishlist, toasts,              ├─ Server components (pages) call services directly
  offline diagnostics queue, cart backup            ├─ Route handlers  /api/*  (JSON, zod validation)
                                                     └─ src/lib/*  business logic (no logic in the UI)
                                                              │
                                                    db.ts adapter ── node-postgres ──► Supabase / PostgreSQL
                                                              └──── PGlite (embedded) when DATABASE_URL is empty
```

* **Next.js** is both frontend and backend (server components + route handlers). **No business rule lives in the browser** – the browser shows what the server calculates.
* `src/lib/pricing.ts` is a pure function used by cart, checkout, order amendment and invoices (single source of truth, unit-tested against Annexe A16).
* `src/lib/orders.ts` owns the order lifecycle and runs every state change inside a database transaction that locks the affected variant rows.
* Roles: `customer`, `order_handler`, `warehouse`, `admin`. Page guards (`pageStaff`) and API guards (`requireRole`) both enforce them; services re-check rules that are role-specific.
* Methodology fit: Agile/iterative – each Annexe rule has a service function, a test and a UI.

## 2. Project layout
```
db/schema.sql              PostgreSQL schema (idempotent, RLS enabled)
src/lib/                   pricing, rules, fx, cart, orders, stock, inventory, promo, auth, validation, logger…
src/app/(site)/            storefront pages
src/app/admin/             staff portal
src/app/api/               route handlers
src/components/            UI (ProductImage = real photos with automatic fallback)
tests/                     vitest: pricing + integration
scripts/                   db-setup, e2e
```

## 3. Database (ERD)
```mermaid
erDiagram
  users ||--o{ addresses : has
  users ||--o{ cart_items : keeps
  users ||--o{ wishlist : saves
  users ||--o{ orders : places
  users ||--o{ auth_tokens : receives
  categories ||--o{ subcategories : contains
  categories ||--o{ products : groups
  subcategories ||--o{ products : classifies
  products ||--o{ variants : "has (size, colour, material)"
  variants ||--o{ stock_movements : "audit trail"
  variants ||--o{ cart_items : in
  orders ||--|{ order_items : contains
  orders ||--o{ order_status_history : logs
  orders ||--o{ contact_attempts : "confirmation calls"
  orders ||--o{ payment_events : payments
  orders ||--o{ returns : may_have
  returns ||--|{ return_items : lists
  order_items ||--o{ return_items : returned_as
  promo_codes ||--o{ promo_redemptions : used
  orders ||--o{ promo_redemptions : applies
  orders }o--|| checkout_sessions : "rate lock (before placing)"
```
Other tables: `settings` (admin-editable rules), `exchange_rates`, `notifications` (email/SMS/staff alerts), `error_logs`, `order_counters` (MS-YYYYMMDD-NNNN).
All money is `NUMERIC(12,2)`; products are priced in PKR; each order stores its currency and locked rate.

## 4. Annexe A → implementation map

| Rule | Where | Notes |
|---|---|---|
| A1 catalogue, variants, filters, size guide, admin CRUD | `catalogue.ts`, `adminCatalog.ts`, `/shop`, `ProductClient`, `SizeGuide` | Variant = own SKU + own stock record |
| A2 accounts | `account.ts`, `auth.ts`, `validation.ts` | bcrypt, lockout 5/15 min, reset 30 min, email verification gate on first order, mobile regexes, 5 addresses |
| A3 cart | `cart.ts`, `CartClient` | live stock on add/view/checkout, clamping with messages, price-change notice, no reservation, 30-day server cart, guest = session |
| A4 currency | `money.ts`, `fx.ts` | GBP = (PKR ÷ rate) × 1.02, half-up rounding every step, 24 h refresh, 72 h fallback, 30-min lock (`checkout_sessions`) |
| A5 limits | `pricing.ts`, `cart.ts` | min/max on goods after discounts; max qty 5 |
| A6 discounts | `pricing.ts` | sale → bundle → loyalty → promo; 30% cap (trims promo, then loyalty, then bundle); promo rules in `promo.ts` |
| A7 delivery, COD fee | `pricing.ts` | bands from `settings` |
| A8 tax | `pricing.ts` | total × rate ÷ (100 + rate) |
| A9 payment | `payments.ts`, `orders.ts` | sandbox gateway; token + last 4 only; COD ≤ Rs 50,000 PK only; bank transfer 48 h |
| A10 confirmation | `orders.ts` (`recordContact`, `amendTx`, `sweepOrders`) | order no., reserve, notifications, contact log, ≤3 no-response, 24 h/48 h auto-cancel |
| A11 stages | `orderFlow.ts`, `orders.ts` | state machine, role per stage, history with staff+time, notification each change |
| A12 live stock | `stock.ts`, `inventory.ts` | available = on hand − reserved, row-locked reservation (first order wins), history, low-stock alert, reorder report, POS endpoint |
| A13 cancel/return | `orders.ts` | customer cancel until picking; 14-day window; sale items → credit/exchange; delivery refund only if faulty/incorrect; pierced jewellery blocked; resellable-only restock |
| A14 roles & dashboard | `AdminShell`, `stats.ts`, `/admin` | all listed dashboard items |
| A15 recommendations | `catalogue.ts#recommend` | complementary category, in stock, ±30%, colour family first, 30-day sales |
| A16 worked examples | `tests/pricing.test.ts` | both examples match exactly |

Decisions where the brief is silent (documented so you can defend them):
* Bundle applies to **one unit** of the cheapest full-price handbag.
* Promo base = full-price goods after bundle and loyalty; minimum spend is checked against the goods subtotal after sale prices.
* If the 30% cap is exceeded, discounts are trimmed in reverse order of application (promo, then loyalty, then bundle).
* Loyalty spend = `goods_total` of **delivered** orders in the last 12 months (returns that complete change the status away from *Delivered* so they stop counting); GBP orders convert at the order's locked rate.
* "Amended" outcome keeps the order awaiting confirmation; the handler then records *Confirmed*.
* After 3 no-response attempts no more can be logged; the order cancels at its deadline.

## 5. API summary (JSON)
Public/customer: `auth/{register,login,logout,me,forgot,reset,verify,resend}`, `account/{profile,addresses}`, `wishlist`, `products/[slug]`, `stock`, `search`, `recommendations`, `currency`, `cart`, `cart/price`, `cart/merge`, `checkout/{quote,place}`, `payments/tokenise`, `orders`, `orders/[no]{,/cancel,/return}`, `log`.
Staff (role-guarded): `staff/alerts`, `staff/orders/[no]/{contact,advance,picked,documents,payment}`, `staff/returns/[id]`, `staff/inventory`, `staff/products…`, `staff/variants/[id]`, `staff/categories`, `staff/promos…`, `staff/settings`, `staff/fx`, `staff/users…`.
Machine: `pos/sale` (`x-api-key`), `cron/sweep` (`Authorization: Bearer`).

## 6. Security
* Passwords: bcrypt (cost 10). Sessions: signed httpOnly, SameSite=Lax, Secure in production JWT cookie, 7 days; user and role re-read from the database on every request (disabling an account takes effect immediately).
* Authorisation on every endpoint and page; customers can only read their own orders.
* All SQL is parameterised. Input validated with zod on the server (and mirrored in forms). React escapes output.
* Cross-site POST/PUT/DELETE blocked by an Origin check; security headers (HSTS, nosniff, frame deny, referrer, permissions).
* Card data: never stored or logged. Production should use a hosted-fields gateway to keep card data off this server entirely (PCI scope).
* Tables have RLS enabled so Supabase's public API cannot read them.
* Login responses do not reveal whether an email exists on password reset; generic message on unknown user.
* Known limits: in-memory rate limiter on `/api/log` is per-process; use a shared store when scaled out.

## 7. Error handling, logging, caching (brief requirements)
* **Graceful failure:** `error.tsx` / `global-error.tsx` / `not-found.tsx` show friendly pages; API errors return a reference id, never a stack trace.
* **Database logging:** every server error → `error_logs` (route, user, request id, stack). Browser errors → `/api/log`.
* **Local file system on network failure:** if the database is unreachable the entry is appended to `logs/diagnostics.log` and replayed into the database the next time it is reachable (tested). In the browser, failed log posts are queued in `localStorage` and sent when back online.
* **Immediate caching of user data on failure:** every cart change is mirrored to `localStorage`; the error boundary re-saves it; the empty-bag page offers *Restore*. Server carts persist in the database for 30 days.

## 8. Known limitations / future work
Email/SMS providers; real payment gateway; store-credit redemption; mobile app (phase 2); additional currencies; image upload from the admin screen (photos come from a URL or from files in `public/products`); automated accessibility audit; shared rate limiter; email change flow.
