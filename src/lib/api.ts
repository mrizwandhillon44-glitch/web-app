/** Route-handler helpers: error mapping, origin check, JSON responses. */
import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { logError, newRequestId } from './logger';
import { getSession } from './auth';

import { HttpError } from './errors';
export { HttpError };
export const bad = (message: string, fields?: Record<string, string>) => new HttpError(400, message, fields);
export const notFound = (message = 'Not found') => new HttpError(404, message);
export const forbidden = (message = 'You do not have permission to do that') => new HttpError(403, message);
export const conflict = (message: string, code?: string) => new HttpError(409, message, undefined, code);

export function zodFields(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = i.path.join('.') || '_';
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: NextRequest, ctx: Ctx) => Promise<Response | Record<string, unknown> | unknown[]>;

export function route(handler: Handler, opts: { skipOrigin?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    const requestId = newRequestId();
    try {
      if (!opts.skipOrigin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const origin = req.headers.get('origin');
        const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
        if (origin && host && new URL(origin).host !== host) throw new HttpError(403, 'Cross-site request blocked');
      }
      const out = await handler(req, ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, fields: e.fields, code: e.code }, { status: e.status });
      }
      if (e instanceof ZodError) {
        const fields = zodFields(e);
        return NextResponse.json({ error: Object.values(fields)[0] ?? 'Please check the highlighted fields', fields }, { status: 422 });
      }
      let userId: number | null = null;
      try { userId = (await getSession())?.id ?? null; } catch { /* ignore */ }
      const ref = await logError(e, { route: new URL(req.url).pathname, method: req.method, userId, requestId });
      return NextResponse.json(
        { error: 'Something went wrong on our side. Your cart has been kept. Please try again.', ref },
        { status: 500 },
      );
    }
  };
}

export async function json<T = any>(req: NextRequest): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpError(400, 'Invalid request body'); }
}
