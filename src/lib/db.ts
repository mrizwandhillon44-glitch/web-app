/**
 * Database access layer.
 *
 *  - DATABASE_URL set   -> node-postgres pool (Supabase / any PostgreSQL)
 *  - DATABASE_URL empty -> embedded PostgreSQL (PGlite) stored in ./.data/pglite
 *
 * Both speak the same SQL, so the application code does not care which one is used.
 * NUMERIC and BIGINT columns are returned as JavaScript numbers.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface QueryResult<T> { rows: T[]; rowCount: number }
export interface Queryable {
  query<T = any>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  mode: 'postgres' | 'pglite';
}

const g = globalThis as unknown as { __msDb?: Promise<Db>; __msReady?: Promise<void> };

async function createPg(url: string): Promise<Db> {
  const pg = await import('pg');
  const { Pool, types } = pg.default ?? pg;
  types.setTypeParser(1700, (v: string) => parseFloat(v)); // NUMERIC
  types.setTypeParser(20, (v: string) => Number(v));       // BIGINT
  const local = /localhost|127\.0\.0\.1/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DB_POOL_MAX) || 5,
    ssl: local ? undefined : { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 20_000, // let idle serverless connections go before the pooler drops them
    keepAlive: true,
  });
  const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<any> }): Queryable => ({
    async query(sql, params) {
      const r = await c.query(sql, params as unknown[]);
      return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
    },
  });
  return {
    mode: 'postgres',
    ...wrap(pool),
    async exec(sql) { await pool.query(sql); },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const out = await fn(wrap(client));
        await client.query('COMMIT');
        return out;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function createPglite(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pglite');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const db = new PGlite(dir, { parsers: { 1700: (v: string) => parseFloat(v), 20: (v: string) => Number(v) } });
  await db.waitReady;
  const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<any> }): Queryable => ({
    async query(sql, params) {
      const r = await c.query(sql, params as unknown[]);
      return { rows: r.rows, rowCount: r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0) };
    },
  });
  return {
    mode: 'pglite',
    ...wrap(db),
    async exec(sql) { await db.exec(sql); },
    async tx(fn) {
      return db.transaction(async (t) => fn(wrap(t as any)));
    },
  };
}

export function getRawDb(): Promise<Db> {
  if (!g.__msDb) {
    const url = process.env.DATABASE_URL?.trim();
    if (!url && process.env.VERCEL) {
      // The embedded database cannot work on Vercel (read-only, non-persistent file system): fail with a clear message instead of a mkdir error.
      return Promise.reject(new Error('DATABASE_URL is not set. In Vercel open Settings > Environment Variables, add DATABASE_URL (your Supabase Transaction pooler string), then redeploy.'));
    }
    g.__msDb = url ? createPg(url) : createPglite();
  }
  return g.__msDb;
}

/** Returns a ready-to-use database: schema applied and demo data seeded on first use. */
export async function db(): Promise<Db> {
  const d = await getRawDb();
  if (!g.__msReady) {
    g.__msReady = (async () => {
      const { ensureSchemaAndSeed } = await import('./seed');
      await ensureSchemaAndSeed(d);
    })().catch((e) => { g.__msReady = undefined; throw e; });
  }
  await g.__msReady;
  return d;
}

export function schemaSql(): string {
  return fs.readFileSync(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');
}
