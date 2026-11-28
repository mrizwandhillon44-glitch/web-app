'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Search, ShoppingBag, User, Heart, Menu, X, Home, Store, Percent, ChevronRight, LogOut, LayoutDashboard } from 'lucide-react';
import { useApp } from './AppProvider';
import { fmt } from '@/lib/money';
import { ProductImage } from './ProductImage';
import Logo from './Logo';

const LINKS = [
  { href: '/shop', label: 'Shop all', match: (p: string, q: URLSearchParams) => p === '/shop' && !q.get('category') && !q.get('sale') },
  { href: '/shop?category=shoes', label: 'Shoes', match: (p: string, q: URLSearchParams) => p === '/shop' && q.get('category') === 'shoes' },
  { href: '/shop?category=handbags', label: 'Handbags', match: (p: string, q: URLSearchParams) => p === '/shop' && q.get('category') === 'handbags' },
  { href: '/shop?category=accessories', label: 'Accessories', match: (p: string, q: URLSearchParams) => p === '/shop' && q.get('category') === 'accessories' },
  { href: '/shop?sale=1', label: 'Sale', match: (p: string, q: URLSearchParams) => p === '/shop' && !!q.get('sale') },
  { href: '/about', label: 'About & help', match: (p: string) => p === '/about' },
];

function HeaderInner({ freeFrom }: { freeFrom: { PKR: number; GBP: number } }) {
  const { user, cartCount, currency, setCurrency, signOut, wishlist } = useApp();
  const path = usePathname();
  const sp = useSearchParams();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isCustomerOrGuest = !user || user.role === 'customer';
  const isStaff = user && user.role !== 'customer';

  useEffect(() => { setMenu(false); setSearch(false); }, [path, sp]);
  useEffect(() => {
    document.body.style.overflow = menu || search ? 'hidden' : '';
    if (search) setTimeout(() => inputRef.current?.focus(), 50);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setSearch(false); } };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [menu, search]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      try { const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`); const d = await r.json(); setResults(d.items ?? []); (window as any).__cur = d.currency; } catch { setResults([]); }
      setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const cur = (path: string) => (path === '/' ? { href: '/', label: 'Home' } : null);
  void cur;
  const bottom = [
    { href: '/', label: 'Home', icon: <Home size={21} />, on: path === '/' },
    { href: '/shop', label: 'Shop', icon: <Store size={21} />, on: path === '/shop' && !sp.get('sale') },
    { href: '/shop?sale=1', label: 'Offers', icon: <Percent size={21} />, on: path === '/shop' && !!sp.get('sale') },
    { href: user ? (isStaff ? '/admin' : '/account') : '/login', label: user ? 'Account' : 'Sign in', icon: <User size={21} />, on: path.startsWith('/account') || path === '/login' || path.startsWith('/admin') },
    { href: '/cart', label: 'Bag', icon: <ShoppingBag size={21} />, on: path === '/cart' || path === '/checkout', count: cartCount },
  ];

  return (
    <>
      <div className="topbar">
        <div className="container">
          <span className="hide-sm"><strong>Free delivery</strong> from {fmt(freeFrom.PKR, 'PKR')} (Pakistan) / {fmt(freeFrom.GBP, 'GBP')} (UK) &nbsp;·&nbsp; Cash on delivery in Pakistan &nbsp;·&nbsp; 14-day returns</span>
          <span className="show-sm-only"><strong>Free delivery</strong> from {fmt(freeFrom.PKR, 'PKR')} / {fmt(freeFrom.GBP, 'GBP')}</span>
        </div>
      </div>
      <header className="nav-shell">
        <div className="container nav-in">
          <button type="button" className="icon-btn menu-toggle" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={22} /></button>
          <Link href="/" className="brand" aria-label="Maison Sole home"><Logo tagline="Pakistan · UK" /></Link>
          <nav aria-label="Main"><ul className="nav-links">
            {LINKS.map((l) => <li key={l.label}><Link href={l.href} aria-current={l.match(path, sp) ? 'page' : undefined}>{l.label}</Link></li>)}
          </ul></nav>
          <div className="nav-actions">
            {isCustomerOrGuest && (
              !user
                ? <div className="cur-toggle hide-sm" role="group" aria-label="Display currency">
                    {(['PKR', 'GBP'] as const).map((c) => <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}>{c === 'PKR' ? 'Rs PKR' : '£ GBP'}</button>)}
                  </div>
                : <span className="cur-pill hide-sm" title="Your region sets your currency">{currency === 'GBP' ? '£ GBP' : 'Rs PKR'}</span>
            )}
            <button type="button" className="icon-btn" aria-label="Search" onClick={() => setSearch(true)}><Search size={20} /></button>
            {isCustomerOrGuest && user && <Link href="/account?tab=wishlist" className="icon-btn hide-sm" aria-label={`Wishlist (${wishlist.length} items)`}><Heart size={20} />{wishlist.length > 0 && <span className="badge-count">{wishlist.length}</span>}</Link>}
            <Link href={user ? (isStaff ? '/admin' : '/account') : '/login'} className="icon-btn hide-sm" aria-label={user ? 'Your account' : 'Sign in'}><User size={20} /></Link>
            {isCustomerOrGuest && <Link href="/cart" className="icon-btn" aria-label={`Shopping bag, ${cartCount} item${cartCount === 1 ? '' : 's'}`}><ShoppingBag size={20} />{cartCount > 0 && <span className="badge-count">{cartCount}</span>}</Link>}
          </div>
        </div>
      </header>

      {/* mobile menu */}
      <div className={`drawer-backdrop${menu ? ' show' : ''}`} onClick={() => setMenu(false)} aria-hidden="true" />
      <aside className={`drawer left${menu ? ' open' : ''}`} aria-label="Menu" aria-hidden={!menu}>
        <div className="drawer-head"><span className="brand"><Logo /></span><button className="icon-btn" aria-label="Close menu" onClick={() => setMenu(false)}><X size={22} /></button></div>
        <div className="drawer-body">
          {LINKS.map((l) => <Link key={l.label} href={l.href} className="d-link">{l.label}<ChevronRight size={16} aria-hidden="true" /></Link>)}
          {user ? (
            <>
              <Link href={isStaff ? '/admin' : '/account'} className="d-link">{isStaff ? 'Staff dashboard' : 'My account'}<ChevronRight size={16} aria-hidden="true" /></Link>
              {!isStaff && <Link href="/track-order" className="d-link">Track an order<ChevronRight size={16} aria-hidden="true" /></Link>}
              {!isStaff && <Link href="/account?tab=wishlist" className="d-link">Wishlist ({wishlist.length})<ChevronRight size={16} aria-hidden="true" /></Link>}
            </>
          ) : (
            <><Link href="/login" className="d-link">Sign in<ChevronRight size={16} aria-hidden="true" /></Link><Link href="/register" className="d-link">Create account<ChevronRight size={16} aria-hidden="true" /></Link></>
          )}
          {!user && (
            <div className="mt-3">
              <div className="label mb-1">Currency</div>
              <div className="cur-toggle" role="group" aria-label="Display currency">
                {(['PKR', 'GBP'] as const).map((c) => <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}>{c === 'PKR' ? 'Rs PKR' : '£ GBP'}</button>)}
              </div>
            </div>
          )}
        </div>
        {user && <div className="drawer-foot"><button className="btn btn-soft btn-block" onClick={signOut}><LogOut size={16} /> Sign out ({user.fullName.split(' ')[0]})</button></div>}
      </aside>

      {/* search */}
      <div className={`search-overlay${search ? ' open' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setSearch(false); }} role="dialog" aria-modal="true" aria-label="Search the catalogue" aria-hidden={!search}>
        <div className="search-box">
          <div className="row"><input ref={inputRef} className="search-input" type="search" placeholder="Search shoes, bags, accessories…" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) window.location.href = `/shop?q=${encodeURIComponent(q.trim())}`; }} aria-label="Search" />
            <button className="icon-btn" aria-label="Close search" onClick={() => setSearch(false)}><X size={22} /></button></div>
          <div className="mt-2" aria-live="polite">
            {searching && <p className="muted sm">Searching…</p>}
            {!searching && q.trim().length >= 2 && results.length === 0 && <p className="muted sm">No matches for “{q}”. Try “heels”, “tote” or “belt”.</p>}
            {results.map((r) => (
              <Link key={r.id} href={`/product/${r.slug}`} className="search-result">
                <span className="search-thumb"><ProductImage sub={r.subSlug} name={r.name} colour={r.colour} seed={r.name} imageUrl={r.imageUrl} /></span>
                <span className="grow"><span className="bold">{r.name}</span><br /><span className="xs muted">{r.sub} · {r.available > 0 ? (r.available <= 5 ? `Only ${r.available} left` : 'In stock') : 'Out of stock'}</span></span>
                <span className="bold nowrap">{fmt(r.price, currency)}</span>
              </Link>
            ))}
            {q.trim().length >= 2 && results.length > 0 && <Link href={`/shop?q=${encodeURIComponent(q.trim())}`} className="link-arrow mt-2">See all results <ChevronRight size={14} /></Link>}
            {q.trim().length < 2 && <div className="chips mt-2">{['heels', 'sneakers', 'tote', 'wallet', 'scarf'].map((s) => <Link key={s} className="chip" href={`/shop?q=${s}`}>{s}</Link>)}</div>}
          </div>
        </div>
      </div>

      {isCustomerOrGuest && (
        <nav className="bottom-nav" aria-label="Quick navigation"><ul>
          {bottom.map((b) => (
            <li key={b.label}><Link href={b.href} aria-current={b.on ? 'page' : undefined}>{b.icon}<span>{b.label}</span>{!!b.count && <span className="badge-count">{b.count}</span>}</Link></li>
          ))}
        </ul></nav>
      )}
      {isStaff && <Link href="/admin" className="hidden"><LayoutDashboard /></Link>}
    </>
  );
}

export default function Header(props: { freeFrom: { PKR: number; GBP: number } }) {
  return <Suspense fallback={<div style={{ height: 'var(--nav-h)' }} />}><HeaderInner {...props} /></Suspense>;
}
