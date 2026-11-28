'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { useApp } from './AppProvider';
import { Price, StockText } from './ui';
import { ProductImage } from './ProductImage';
import type { ProductCardDTO } from '@/lib/catalogue';
import { stockInfo } from '@/lib/stockinfo';

/** Product cards with live availability (A12): the grid re-checks stock every 20 seconds while the tab is visible. */
export function useLiveAvailability(products: { id: number; available: number }[], every = 20000) {
  const [live, setLive] = useState<Record<number, number>>({});
  const key = products.map((p) => p.id).join(',');
  useEffect(() => {
    setLive({});
    if (!key) return;
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/stock?p=${key}`, { cache: 'no-store' });
        if (r.ok && !stop) setLive((await r.json()).products ?? {});
      } catch { /* offline - keep showing last known stock */ }
    };
    const t = setInterval(tick, every);
    const vis = () => { if (!document.hidden) void tick(); };
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [key, every]);
  return (p: { id: number; available: number }) => live[p.id] ?? p.available;
}

export function ProductCard({ p, available, priority }: { p: ProductCardDTO; available: number; priority?: boolean }) {
  const { wishlist, toggleWish, user } = useApp();
  const wished = wishlist.includes(p.id);
  const st = stockInfo(available);
  const href = `/product/${p.slug}`;
  const firstColour = p.colours[0];
  void priority;
  return (
    <article className={`p-card${st.state === 'out' ? ' is-out' : ''}`}>
      <div className="p-media">
        <ProductImage sub={p.subSlug} name={p.name} colour={firstColour?.hex ?? '#888'} seed={p.code} imageUrl={p.imageUrl} />
        <div className="p-badges">
          {p.sale != null && <span className="badge sale">Sale</span>}
          {p.isNew && <span className="badge new">New</span>}
          {st.state === 'low' && <span className="badge low">{st.label}</span>}
          {st.state === 'out' && <span className="badge out">Out of stock</span>}
        </div>
        {(user?.role ?? 'customer') === 'customer' && (
          <button type="button" className="wish-btn" aria-pressed={wished} aria-label={wished ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`} onClick={() => toggleWish(p.id)}>
            <Heart size={18} />
          </button>
        )}
      </div>
      <div className="p-body">
        <span className="p-cat">{p.subName}</span>
        <h3 className="p-title"><Link href={href}>{p.name}</Link></h3>
        <div className="dots" aria-label={`${p.colours.length} colour${p.colours.length === 1 ? '' : 's'}`}>
          {p.colours.slice(0, 5).map((c) => <span key={c.name} className="dot" style={{ background: c.hex }} title={c.name} />)}
          {p.colours.length > 5 && <span className="xs muted">+{p.colours.length - 5}</span>}
        </div>
        <Price price={p.price} sale={p.sale} currency={p.currency} />
        <StockText available={available} />
      </div>
    </article>
  );
}

export default function ProductGrid({ products, cols4, rail }: { products: ProductCardDTO[]; cols4?: boolean; rail?: boolean }) {
  const avail = useLiveAvailability(products);
  return (
    <div className={rail ? 'rail' : `products-grid${cols4 ? ' cols-4' : ''}`}>
      {products.map((p, i) => <ProductCard key={p.id} p={p} available={avail(p)} priority={i < 4} />)}
    </div>
  );
}
