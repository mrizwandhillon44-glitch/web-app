# What was wrong in the original HTML prototype, and what changed

## Business-rule errors (did not match Annexe A)
| Original | Problem | Now |
|---|---|---|
| Categories: men / women / sneakers / kids / bags | Brief defines **Shoes, Handbags, Accessories** with 17 sub-categories | Exact A1 structure |
| Loyalty 2% / 5% / 8% | Brief: Bronze 0%, Silver 5% (≥ Rs 50,000), Gold 10% (≥ Rs 150,000) | Correct, admin-editable |
| Delivery: free over Rs 5,000 else Rs 250; same in GBP | Brief has three bands per currency (Rs 250/150/free, £4.99/2.99/free) | A7 bands |
| Discount cap scaled all discounts / double-converted GBP | Wrong cap and rounding | Cap on full-price goods, trimmed deterministically; per-unit conversion then half-up rounding |
| Bundle took 10% of the whole bag line; any shoe counted | Brief: cheapest full-price handbag, one per order | One unit, full-price only |
| Promo "expired" compared to a hard-coded date | Fake | Real start/end dates, usage and per-customer limits |
| Sign-in accepted any email + 8 characters, lockout in `localStorage` | No real security | Hashed passwords, server-side lockout, roles |
| Stock generated from a string hash | Not real | One stock record per variant in the database, reservation rules, history |
| Everything in `localStorage` | No backend | Next.js + PostgreSQL |
| Product list, footer, hero claims ("42 stores", "1,240+ styles", testimonials) | Invented | Removed or computed from real data |
| Dead "social login" buttons, newsletter and contact forms | Non-functional | Removed (contact details shown instead) |

## Design, colour and responsive fixes
| Issue | Fix |
|---|---|
| Muted text 4.41:1, accent text 4.42:1, struck-through price **2.83:1**, "Out of stock" badge **3.19:1**, admin sidebar labels **2.73:1**, warning text 3.86:1 (all below WCAG AA 4.5:1) | New palette: every text pair ≥ 4.5:1 (e.g. muted `#675E55` 5.95:1, accent `#AE4425` 5.39:1) |
| Quick-add only on `:hover` → unusable on tablets/phones wider than 767 px | Removed hover-only controls; whole card is a link; `@media (hover:hover)` only for decoration |
| 337 inline styles, Bootstrap + 5 CDN scripts, Google font `@import` | One stylesheet, self-hosted fonts (no third-party requests → also better for UK GDPR), lucide icons |
| 11 hotlinked photos (could break / be removed) | Real photos everywhere (no illustrations): real-photo support: admin photo URL, files in `public/products`, and the prototype's photos for matching product types; any photo that fails to load falls back to the illustration |
| Unclosed `<p>` on the home page, 2 `<img>` without `alt`, an icon-only button without a label | Fixed; every control labelled; skip link; visible focus rings |
| Filters hidden on tablet | Filter drawer up to 991 px, sticky sidebar above |
| Sticky add-to-bag bar covered size chips on phones | Compact bar, hint text moved out |
| Icon buttons 40 px and quantity steppers 36 px (below the 44 px touch guideline) | Buttons, chips and steppers ≥ 44 px (36 px only for dense admin controls) |
| Prices shown inconsistently | Always 2 decimals with `Rs 12,000.00` / `£24.48` |

The new pages were checked in a real headless browser at 390 px (phone), 820 px (tablet) and 1366 px (desktop) for horizontal overflow and console errors (none found). The original prototype was reviewed from its source (CSS/JS/HTML), not run, so the list above only includes problems visible in the code.
