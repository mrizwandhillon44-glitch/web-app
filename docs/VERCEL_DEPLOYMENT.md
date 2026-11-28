# Deploying Maison Sole to Vercel (free) - end-to-end plan

Stack on the free tier: **Vercel Hobby** (the Next.js app) + **Supabase** (PostgreSQL). Free-tier limits change, so check each site's pricing page before you start.
Total time: about 45 minutes the first time.

## Phase 0 - Prepare the project (local, 10 min)
1. Unzip, `npm install`, `npm run dev`, and click through the shop once so you know it works.
2. Run `npm test` and `npm run build`. Both must succeed before you deploy.
3. **Secrets:** `.env.local` holds your Unsplash key. It is in `.gitignore` - never commit it. Regenerate your Unsplash keys (they were pasted in a chat).
4. Generate a session secret: `openssl rand -base64 48` (or any 48+ random characters). Keep it for Phase 3.

## Phase 1 - Database on Supabase (10 min)
1. Create a free project at supabase.com (pick the region nearest your customers; the project is set up for **Mumbai / ap-south-1**). Save the database password.
2. Click the **Connect** button at the top of the Supabase dashboard (older UI: *Project Settings > Database > Connection string*), choose **Transaction pooler**, and copy the **Transaction pooler** URI (port 6543) and put your password in it. This is your `DATABASE_URL`. The pooler is the right choice for Vercel because every request is a short-lived serverless function.
   If your password has special characters (`@ ! & * # / ? %`), URL-encode them in the string (`@` = `%40`, `!` = `%21`, `&` = `%26`, `*` = `%2A`) or choose a letters-and-numbers-only password.
3. Create the tables and demo data (easiest, from your computer): put `DATABASE_URL=<the string>` in a new line of `.env.local`, then run `npm run db:setup`. It prints `Database ready (postgres)` and the row counts (36 products ...). The app would also do this by itself on the first request, but doing it now lets you see any connection error immediately. Alternative: paste `db/schema.sql` in the Supabase SQL editor.
   Remember to remove (or comment out) that `DATABASE_URL` line again if you want local development to use the built-in database.

## Phase 2 - Put the code on GitHub (5 min)
1. Create a private repository, then from the project folder: `git init`, `git add .`, `git commit -m "Maison Sole"`, `git remote add origin <url>`, `git push -u origin main`.
2. Check on GitHub that `.env.local` is **not** there.

## Phase 3 - Create the Vercel project (10 min)
1. vercel.com > *Add New > Project* > import the repository. Framework: Next.js (auto-detected); build and output settings stay default.
2. Add **Environment Variables** (Production, and Preview if you want):

| Name | Value |
|---|---|
| `DATABASE_URL` | the Supabase pooler URI from Phase 1 |
| `SESSION_SECRET` | your random 48+ characters (required in production) |
| `APP_URL` | your final site URL, e.g. `https://maison-sole.vercel.app` (set after the first deploy, then redeploy) |
| `FX_API_URL` | `https://open.er-api.com/v6/latest/GBP` |
| `CRON_SECRET` | a long random string |
| `POS_API_KEY` | a long random string (not `change-me-pos-key`) |
| `DEV_SHOW_LINKS` | `true` for a demo / marking (see note below) |
| `AUTO_PHOTOS` | `off` (Vercel's file system is read-only; photos still load) |
| `LOG_DIR` | `/tmp/logs` |

3. Click **Deploy**. When it finishes, open the URL; the first request seeds the database (a few seconds).
4. Set `APP_URL` to the real URL and redeploy so verification / reset links point to the right address.

> **Email note:** this project does not send real email (`src/lib/notify.ts` is a stub). With `DEV_SHOW_LINKS=true` the verification and reset links appear on screen, which is what lets a tester verify an account and check out. If you set it to `false` without connecting an email provider (Resend, SMTP ...), nobody can verify their email. Only set `false` after wiring a provider into `deliver()`.

## Phase 4 - Scheduled job (2 min)
`vercel.json` runs `/api/cron/sweep` once a day (`0 2 * * *`). The Hobby plan only allows daily cron jobs; a faster schedule such as every 15 minutes makes the deployment fail. The app also sweeps (cancels unpaid orders, refreshes the exchange rate) whenever staff pages or the alert poll load, so automatic cancellation does not depend on the cron alone. On a paid plan you may change the schedule to `*/15 * * * *`.
Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically when `CRON_SECRET` is set.

## Phase 5 - Test the live site (10 min)
- [ ] Home, `/shop`, a product page: photos load, no blank cards, PKR / GBP switch works.
- [ ] Register, verify (link on screen), add to bag, check out with test card `4242 4242 4242 4242`; order number looks like `MS-YYYYMMDD-NNNN`.
- [ ] Declined card `4000 0000 0000 0002` shows a clear error.
- [ ] Sign in as the administrator (README > Demo accounts): products, orders, stock, logs.
- [ ] `https://<your-site>/api/cron/sweep` without the header returns 401; with the header returns ok.
- [ ] Mobile phone width: menu, filters, checkout.
- [ ] Supabase *Table editor*: `orders`, `users`, `error_logs` contain rows.

## Phase 6 - Make it safe to share (10 min)
1. **Change the demo passwords** (or delete the demo accounts) - they are public in the README. At minimum change the administrator password in Admin > Users.
2. Regenerate the Unsplash keys; keep them only in `.env.local`.
3. In Supabase, keep the database password private; never expose `DATABASE_URL` in client code (the project only reads it on the server).
4. Optional custom domain: Vercel > *Settings > Domains*, then update `APP_URL`.

## Phase 7 - Updates and maintenance
- Every `git push` to `main` redeploys automatically; pull requests get preview URLs.
- Rollback: Vercel > *Deployments* > pick an older one > *Promote to Production*.
- Errors: Admin > Logs, Vercel > *Logs*, Supabase > *Logs*.
- Database backups: Supabase free projects do not include on-demand backups; export important data (Table editor > export CSV, or `pg_dump`) before big changes. Free Supabase projects pause after a period of inactivity - open the dashboard to resume.
- Photos: add your own by setting a **Photo URL** in Admin > Products (files in `public/products` also work if you commit them to GitHub).

## Common problems
| Symptom | Fix |
|---|---|
| Build fails with a cron error | `vercel.json` schedule is more frequent than daily on the Hobby plan: use `0 2 * * *` |
| Every page shows a database error | `DATABASE_URL` missing or wrong; use the pooler URI with the real password; redeploy |
| Data disappears after a deploy | `DATABASE_URL` is empty, so the app used the temporary built-in database |
| Customers cannot verify email | `DEV_SHOW_LINKS` is `false` with no email provider |
| Links in verify / reset pages point to localhost | `APP_URL` not updated; set it and redeploy |
| "SESSION_SECRET" error on start | Set a 32+ character `SESSION_SECRET` in Vercel |
| Photos missing | Check the browser's network access to images.pexels.com; or set Photo URLs in Admin |


## Speed: keep the app and the database in the same region
Every page makes several database queries, so the distance between Vercel and Supabase is the biggest factor in speed.
- `vercel.json` sets `"regions": ["bom1"]` (Mumbai) because the Supabase project is in `ap-south-1` (Mumbai). Check it matches: the pooler host in your `DATABASE_URL` looks like `aws-0-ap-south-1.pooler.supabase.com`.
- If your Supabase region is different, change `bom1` to the nearest Vercel region: Singapore `sin1`, London `lhr1`, Frankfurt `fra1`, US East `iad1`, US West `sfo1`. Hobby plans allow one region.
- After changing `vercel.json`, redeploy. You can confirm under *Project > Settings > Functions > Function Region*.
- First request after a quiet period is slower (a cold start); later requests are fast.
