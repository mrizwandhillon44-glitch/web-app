import type { ReactNode } from 'react';
import { fmt, type Currency } from '@/lib/money';
import { stockInfo } from '@/lib/stockinfo';
import { STATUS_LABEL, type OrderStatus } from '@/lib/orderFlow';

export function Price({ price, sale, currency, size }: { price: number; sale?: number | null; currency: Currency; size?: 'lg' }) {
  return (
    <span className={size === 'lg' ? undefined : 'p-price'} style={size === 'lg' ? { display: 'contents' } : undefined}>
      <span className="price-now">{fmt(sale ?? price, currency)}</span>
      {sale != null && <span className="price-was"><span className="sr-only">Was </span>{fmt(price, currency)}</span>}
    </span>
  );
}

export function StockText({ available, threshold }: { available: number; threshold?: number }) {
  const s = stockInfo(available, threshold);
  return <span className={`stock-text ${s.state}`}>{s.label}</span>;
}

const STATUS_CLASS: Record<OrderStatus, string> = {
  awaiting_confirmation: 's-await', confirmed: 's-go', picking_packing: 's-go', dispatched: 's-go', out_for_delivery: 's-go', delivered: 's-done',
  not_delivered: 's-bad', cancelled: 's-bad', returned_to_sender: 's-bad', return_requested: 's-ret', return_received: 's-ret', refunded: 's-ret',
};
export function StatusTag({ status }: { status: string }) {
  return <span className={`status ${STATUS_CLASS[status as OrderStatus] ?? 's-go'}`}>{STATUS_LABEL[status as OrderStatus] ?? status}</span>;
}

export function Note({ kind = 'info', children, icon }: { kind?: 'info' | 'warn' | 'ok' | 'danger' | 'accent'; children: ReactNode; icon?: ReactNode }) {
  return <div className={`note ${kind}`} role={kind === 'danger' || kind === 'warn' ? 'alert' : undefined}>{icon}<div className="grow">{children}</div></div>;
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty">{icon}<h3 className="h3">{title}</h3>{children && <p>{children}</p>}{action && <div className="mt-3">{action}</div>}</div>;
}

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="page-head">
      <div className="container"><ol className="crumb" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map((c, i) => (
          <li key={i} style={{ display: 'contents' }}>
            {i > 0 && <span aria-hidden="true">/</span>}
            {c.href ? <a href={c.href}>{c.label}</a> : <span aria-current="page">{c.label}</span>}
          </li>
        ))}
      </ol></div>
    </nav>
  );
}

export function Field({ label, error, hint, children, id }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; id: string }) {
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <div className="err" id={`${id}-err`} role="alert">{error}</div> : hint ? <div className="hint" id={`${id}-hint`}>{hint}</div> : null}
    </div>
  );
}
