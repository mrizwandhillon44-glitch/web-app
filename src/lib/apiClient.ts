'use client';
/** Browser helpers: JSON fetch wrapper, offline diagnostics queue, and crash-safe cart cache. */

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields?: Record<string, string>, public code?: string, public ref?: string) { super(message); }
}

const DIAG_KEY = 'ms_diag_queue';
const CART_BACKUP = 'ms_cart_backup';
const GUEST_CART = 'ms_guest_cart';

const safe = <T,>(fn: () => T, fallback: T): T => { try { return fn(); } catch { return fallback; } };

export function queueDiagnostic(entry: Record<string, unknown>) {
  safe(() => {
    const q = JSON.parse(localStorage.getItem(DIAG_KEY) || '[]');
    q.push({ ...entry, at: new Date().toISOString() });
    localStorage.setItem(DIAG_KEY, JSON.stringify(q.slice(-50)));
  }, undefined);
}
export async function flushDiagnostics() {
  const q: any[] = safe(() => JSON.parse(localStorage.getItem(DIAG_KEY) || '[]'), []);
  if (!q.length || !navigator.onLine) return;
  const left: any[] = [];
  for (const e of q) {
    try { const r = await fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) }); if (!r.ok) left.push(e); }
    catch { left.push(e); }
  }
  safe(() => localStorage.setItem(DIAG_KEY, JSON.stringify(left)), undefined);
}
export async function reportClientError(message: string, stack?: string, context?: Record<string, unknown>) {
  const body = { message, stack, route: location.pathname, context };
  try {
    const r = await fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
    if (!r.ok) queueDiagnostic(body);
  } catch { queueDiagnostic(body); } // network failure: keep it locally and send when we are back online
}

export async function api<T = any>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch (e) {
    queueDiagnostic({ message: `Network failure calling ${url}`, route: location.pathname, context: { url } });
    throw new ApiError('We could not reach the server. Check your connection - your bag has been kept safe on this device.', 0, undefined, 'NETWORK');
  }
  let data: any = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', res.status, data?.fields, data?.code, data?.ref);
  return data as T;
}

/* ----- guest cart (browser session) + local backup of every cart (A3 and "immediate caching" requirement) ----- */
export interface GuestItem { variantId: number; qty: number; priceSeenPkr?: number | null }
export const getGuestCart = (): GuestItem[] => safe(() => JSON.parse(sessionStorage.getItem(GUEST_CART) || '[]'), []);
export const setGuestCart = (items: GuestItem[]) => { safe(() => sessionStorage.setItem(GUEST_CART, JSON.stringify(items)), undefined); backupCart(items); };
export const clearGuestCart = () => safe(() => sessionStorage.removeItem(GUEST_CART), undefined);
export function backupCart(items: GuestItem[]) {
  safe(() => localStorage.setItem(CART_BACKUP, JSON.stringify({ items, savedAt: Date.now() })), undefined);
}
export function readBackup(): { items: GuestItem[]; savedAt: number } | null {
  return safe(() => { const v = JSON.parse(localStorage.getItem(CART_BACKUP) || 'null'); return v && Array.isArray(v.items) ? v : null; }, null);
}
export const getPromo = (): string => safe(() => sessionStorage.getItem('ms_promo') || '', '');
export const setPromo = (c: string) => safe(() => (c ? sessionStorage.setItem('ms_promo', c) : sessionStorage.removeItem('ms_promo')), undefined);
