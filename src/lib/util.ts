/** Convert Dates etc. into JSON-safe values so server data can be passed to client components. */
export const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export function fmtDate(d: string | Date | null | undefined, withTime = true): string {
  if (!d) return '-';
  const x = new Date(d);
  const date = x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });
  if (!withTime) return date;
  return `${date}, ${x.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}`;
}
export function timeLeft(deadline: string | Date): { label: string; ms: number; critical: boolean } {
  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return { label: 'Overdue', ms, critical: true };
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4);
  return { label: h > 0 ? `${h}h ${m}m left` : `${m}m left`, ms, critical: ms < 3 * 3.6e6 };
}
