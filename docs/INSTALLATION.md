# Installation guide

## Requirements
* Node.js **20.9+** (22 LTS recommended) and npm 10+
* A modern browser. No other software: the default database is embedded PostgreSQL (PGlite).
* Optional: a Supabase project (PostgreSQL) for a hosted database.

## A. Local development (embedded database)
```bash
unzip maison-sole-nextjs.zip && cd maison-sole
npm install
npm run dev
```
Open http://localhost:3000. The first request creates `./.data` and seeds demo data (a few seconds).
`npm run db:reset` wipes it.

## B. Local development with Supabase
1. Supabase dashboard → **Project Settings → Database → Connection string → URI**. Copy it.
2. `cp .env.example .env.local` and set `DATABASE_URL="postgresql://postgres.xxxx:PASSWORD@aws-0-xx.pooler.supabase.com:6543/postgres"`.
3. `npm run db:setup` – creates all tables (with row level security) and loads demo data.
4. `npm run dev`.

## C. Production
```bash
cp .env.example .env.local
# set SESSION_SECRET (openssl rand -base64 48), APP_URL, DATABASE_URL, POS_API_KEY, CRON_SECRET, DEV_SHOW_LINKS (keep true until a real email provider is connected)
npm run build && npm start
```
Deploying to Vercel: follow `docs/VERCEL_DEPLOYMENT.md` (full plan). In short: import the repo, add the same variables in *Project → Settings → Environment Variables*, deploy.
The embedded database is for local use only; on Vercel always set `DATABASE_URL` (the serverless file system is not persistent).

### Environment variables
| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL/Supabase URI. Empty = embedded local database |
| `SESSION_SECRET` | Signs login cookies. **Required** for `npm start` (≥32 chars) |
| `APP_URL` | Base URL used in verification / reset links |
| `FX_API_URL` | Live rate source; must return `{ "rates": { "PKR": n } }` for base GBP |
| `CRON_SECRET` | Bearer token for `/api/cron/sweep` |
| `POS_API_KEY` | `x-api-key` for `/api/pos/sale` (till integration). Unset = endpoint disabled |
| `DEV_SHOW_LINKS` | `true` shows verification/reset links on screen (demo). Use `false` in production |
| `LOG_DIR`, `PGLITE_DIR` | Optional folders for the diagnostics file and embedded DB |

## Troubleshooting
| Symptom | Fix |
|---|---|
| `SESSION_SECRET must be set…` on `npm start` | Add a real secret to `.env.local` (see above) |
| Sign-in shows "Something went wrong" in production | Same – secret missing/too short |
| UK prices missing, "UK checkout is temporarily unavailable" | The exchange rate is older than 72 h and the live source is unreachable. *Admin → Rules & exchange rate → Refresh / set manually* |
| Port 3000 busy | `npx next dev -p 3001` |
| Want a clean demo | `npm run db:reset` then `npm run dev` |
| Supabase connection timeout | Use the pooler URI; check the password has no unescaped special characters (URL-encode them) |
