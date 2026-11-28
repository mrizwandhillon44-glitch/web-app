/**
 * Diagnostic logging (brief: "logging all diagnostic data at the point of error to a database;
 * saving of all diagnostic data to the local file system in the case of a network failure").
 *
 *  1. Every error is written to the error_logs table together with route, user and request id.
 *  2. If the database cannot be reached, the entry is appended to logs/diagnostics.log (JSON lines).
 *  3. The next time the database is reachable, buffered file entries are replayed into error_logs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getRawDb } from './db';

export interface LogContext {
  level?: 'error' | 'warn' | 'info';
  route?: string;
  method?: string;
  userId?: number | null;
  requestId?: string;
  source?: 'server' | 'client';
  context?: Record<string, unknown>;
}

const logDir = () => process.env.LOG_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'logs') : path.join(process.cwd(), 'logs')); // Vercel: only /tmp is writable
const logFile = () => path.join(logDir(), 'diagnostics.log');

export function newRequestId(): string {
  return 'req_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

function toEntry(err: unknown, ctx: LogContext) {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err));
  return {
    level: ctx.level ?? 'error',
    message: e.message.slice(0, 2000),
    stack: (e.stack ?? '').slice(0, 6000),
    route: ctx.route ?? null,
    method: ctx.method ?? null,
    user_id: ctx.userId ?? null,
    request_id: ctx.requestId ?? newRequestId(),
    context: ctx.context ?? null,
    source: ctx.source ?? 'server',
    created_at: new Date().toISOString(),
  };
}

async function insert(entry: ReturnType<typeof toEntry>) {
  const d = await getRawDb();
  await d.query(
    `insert into error_logs(level,message,stack,route,method,user_id,request_id,context,source,created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)`,
    [entry.level, entry.message, entry.stack, entry.route, entry.method, entry.user_id, entry.request_id,
     entry.context ? JSON.stringify(entry.context) : null, entry.source, entry.created_at],
  );
}

function writeFile(entry: ReturnType<typeof toEntry>) {
  try {
    fs.mkdirSync(logDir(), { recursive: true });
    fs.appendFileSync(logFile(), JSON.stringify(entry) + '\n');
  } catch (fsErr) {
    console.error('[logger] could not write diagnostics file', fsErr);
  }
}

let replaying = false;
export async function replayFileLogs(): Promise<number> {
  if (replaying || !fs.existsSync(logFile())) return 0;
  replaying = true;
  try {
    const lines = fs.readFileSync(logFile(), 'utf8').split('\n').filter(Boolean);
    let n = 0;
    for (const l of lines) { try { await insert(JSON.parse(l)); n++; } catch { /* keep going */ } }
    fs.renameSync(logFile(), logFile().replace('.log', `.replayed-${Date.now()}.log`));
    return n;
  } catch { return 0; } finally { replaying = false; }
}

/** Never throws. Returns the request id so it can be shown to the user as a reference. */
export async function logError(err: unknown, ctx: LogContext = {}): Promise<string> {
  const entry = toEntry(err, ctx);
  if (ctx.level !== 'info') console.error(`[${entry.level}] ${entry.request_id} ${entry.message}`);
  try {
    await insert(entry);
    if (fs.existsSync(logFile())) void replayFileLogs();
  } catch {
    writeFile(entry); // database / network unavailable -> local file system
  }
  return entry.request_id;
}
