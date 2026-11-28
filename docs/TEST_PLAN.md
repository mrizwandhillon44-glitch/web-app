# Test plan and results

## Strategy
| Level | Tool | What it proves | Run |
|---|---|---|---|
| Unit | Vitest | Pricing engine, rounding, formatting, discount order/cap, delivery bands, COD, limits | `npm test` |
| Integration | Vitest + real PostgreSQL engine (PGlite) | Order lifecycle, stock arithmetic, race for last unit, confirmation rules, automatic cancellation, returns, lockout, logging fall-back | `npm test` |
| End-to-end (HTTP) | `scripts/e2e.ts` against the running app | Customer journey, back-office journey, live stock, roles, security headers | `npm run e2e` |
| Visual / responsive | Headless Chromium at 390, 820, 1366 px | No horizontal overflow, no console errors, layouts reviewed by eye | manual (see results) |
| Static | `tsc --noEmit`, `npm audit` | Type safety; no known vulnerable dependencies | `npx tsc --noEmit`, `npm audit` |

## Results (last run)
| Suite | Result |
|---|---|
| Unit + integration tests (`npm test`) | **61 / 61 pass** (pricing incl. both Annexe A16 examples, order lifecycle, sandbox payments, FX fallback, shop URL builder, product photos) |
| HTTP end-to-end | **71 / 71 pass** (incl. 11 `/shop` filter URLs and POS integration) |
| Browser crawl (`tests/ui/crawl.cjs`) | **146 page loads, 0 errors**: every product, shop, cart, checkout, account and admin page as guest / customer / admin / handler / warehouse at 390 px and 1366 px (console errors, 5xx, error pages, sideways overflow) |
| Browser payment tests (`tests/ui/payment.cjs`, `new-customer*.cjs`) | PK and UK: invalid card, expired card, declined, insufficient funds, success, COD, bank transfer; brand-new PK and UK customers register, add an address, verify email in place and pay |
| TypeScript | clean |
| `npm audit` | 0 vulnerabilities |
| Page smoke test (real logins) | 17 staff pages + 9 customer pages render without errors |
| Overflow check (390 / 820 / 1366 px) | no horizontal overflow on home, shop, product, cart, checkout, dashboard, order detail |

## Requirement traceability (selected)
| ID | Requirement | Test |
|---|---|---|
| T1 | A16 example 1: Rs 19,535.00, tax Rs 2,979.92 | `pricing.test.ts` |
| T2 | A16 example 2: £65.82, VAT £10.97 | `pricing.test.ts` |
| T3 | Discount cap 30% | `pricing.test.ts` |
| T4 | Promo rejected with specific reason (unknown/expired/used up/below minimum/sale) | pricing + integration |
| T5 | Order placed → reserved, on hand unchanged; confirmed → both fall | integration |
| T6 | Two customers, last unit → first wins, second told "no longer available" | integration |
| T7 | Cancel before confirmation releases reservation; after confirmation restores on-hand | integration |
| T8 | COD/bank transfer confirmed by phone only; max 3 no-response attempts | integration |
| T9 | Unconfirmed after 24 h (48 h bank transfer) → auto-cancel, stock released, card refunded | integration |
| T10 | Cannot skip stages; dispatch needs picking, printed documents, courier, tracking | integration + e2e |
| T11 | Failed delivery ×3 → returned to sender, stock restored | integration |
| T12 | Returns: 14-day window, jewellery blocked, resellable-only restock, delivery refund only if faulty, sale items → credit | integration |
| T13 | Lockout after 5 failures for 15 min | integration + e2e |
| T14 | Email must be verified before first order | integration + e2e |
| T15 | Card numbers never stored; declined card stops before reservation | integration + e2e |
| T16 | Every `/shop` filter/chip combination renders (regression: server called a client-only function) | e2e 1b + `regressions.test.ts` |
| T17 | Live FX down: stored rate used for 72 h, then UK checkout paused; failed fetch not retried on every render | `fx-fallback.test.ts` |
| T18 | Product photo priority and fallback to real keyword photo (never an illustration) | `regressions.test.ts` + browser |
| T16 | DB logging; local-file fall-back when DB unreachable; replay | integration |
| T17 | Roles: customers/warehouse/handler cannot use each other's endpoints | e2e |
| T18 | POS sale reduces website stock; wrong key rejected | integration + e2e |
| T19 | UK order: GBP at locked rate, VAT 20%, £ delivery band, no COD | integration + manual check |
| T20 | Cross-site POST blocked; security headers | e2e |

## Not tested / manual checks to do before submission
* Live Supabase connection (tested on embedded PostgreSQL only).
* Live exchange-rate API (sandbox had no access to it).
* Real email/SMS delivery and a real payment gateway (simulated).
* Automated accessibility audit (axe/Lighthouse), screen-reader walkthrough.
* Real devices (only emulated viewports were used).
* Load/performance testing.
