'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { api, ApiError, backupCart, clearGuestCart, flushDiagnostics, getGuestCart, reportClientError, setGuestCart, type GuestItem } from '@/lib/apiClient';

export interface AppUser { id: number; fullName: string; email: string; role: string; region: 'PK' | 'UK'; emailVerified: boolean }
type ToastKind = 'ok' | 'err' | 'info';
interface Toast { id: number; msg: ReactNode; kind: ToastKind }
interface Ctx {
  user: AppUser | null; currency: 'PKR' | 'GBP'; cartCount: number; wishlist: number[];
  toast: (msg: ReactNode, kind?: ToastKind) => void;
  addToCart: (variantId: number, qty: number, priceSeenPkr: number) => Promise<boolean>;
  setCartQty: (variantId: number, qty: number) => Promise<void>;
  setCount: (n: number) => void;
  toggleWish: (productId: number) => Promise<void>;
  setCurrency: (c: 'PKR' | 'GBP') => Promise<void>;
  signOut: () => Promise<void>;
  afterLogin: () => void;
}
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(AppCtx); if (!c) throw new Error('useApp outside provider'); return c; };

export default function AppProvider({ initial, children }: { initial: { user: AppUser | null; currency: 'PKR' | 'GBP'; cartCount: number; wishlist: number[] }; children: ReactNode }) {
  const router = useRouter();
  const [user] = useState(initial.user);
  const [cartCount, setCount] = useState(initial.cartCount);
  const [wishlist, setWishlist] = useState(initial.wishlist);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tid = useRef(0);
  const isCustomer = !user || user.role === 'customer';

  const toast = useCallback((msg: ReactNode, kind: ToastKind = 'info') => {
    const id = ++tid.current;
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'err' ? 6500 : 4200);
  }, []);

  // guest cart count (browser session) - and global error diagnostics
  useEffect(() => {
    if (!user) setCount(getGuestCart().reduce((a, i) => a + i.qty, 0));
    const onErr = (e: ErrorEvent) => { void reportClientError(e.message, e.error?.stack); };
    const onRej = (e: PromiseRejectionEvent) => { void reportClientError(String(e.reason?.message ?? e.reason), e.reason?.stack); };
    const onOnline = () => { void flushDiagnostics(); };
    window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej); window.addEventListener('online', onOnline);
    void flushDiagnostics();
    return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); window.removeEventListener('online', onOnline); };
  }, [user]);

  const addToCart = useCallback(async (variantId: number, qty: number, priceSeenPkr: number) => {
    try {
      if (user) {
        const r = await api<{ view: { count: number } }>('/api/cart', { body: { op: 'add', variantId, qty } });
        setCount(r.view.count);
      } else {
        const items = getGuestCart();
        const ex = items.find((i) => i.variantId === variantId);
        const want = (ex?.qty ?? 0) + qty;
        const next: GuestItem[] = ex ? items.map((i) => (i.variantId === variantId ? { ...i, qty: want, priceSeenPkr } : i)) : [...items, { variantId, qty, priceSeenPkr }];
        const r = await api<{ view: { lines: { variantId: number; qty: number }[]; count: number } }>('/api/cart/price', { body: { items: next } });
        const line = r.view.lines.find((l) => l.variantId === variantId);
        if (!line) throw new ApiError('Sorry, that size and colour is out of stock.', 409);
        if (line.qty < want) {
          setGuestCart(r.view.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, priceSeenPkr: items.find((i) => i.variantId === l.variantId)?.priceSeenPkr ?? priceSeenPkr })));
          setCount(r.view.count);
          toast(`Only ${line.qty} available - your bag now has ${line.qty}.`, 'err');
          return false;
        }
        setGuestCart(next); setCount(next.reduce((a, i) => a + i.qty, 0));
      }
      toast(<span>Added to your bag. <a href="/cart">View bag</a></span>, 'ok');
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not add to bag', 'err');
      return false;
    }
  }, [user, toast]);

  const setCartQty = useCallback(async (variantId: number, qty: number) => {
    if (user) {
      const r = await api<{ view: { count: number } }>('/api/cart', { body: { op: qty <= 0 ? 'remove' : 'set', variantId, qty } });
      setCount(r.view.count);
    } else {
      const items = getGuestCart().map((i) => (i.variantId === variantId ? { ...i, qty } : i)).filter((i) => i.qty > 0);
      setGuestCart(items); setCount(items.reduce((a, i) => a + i.qty, 0));
    }
  }, [user]);

  const toggleWish = useCallback(async (productId: number) => {
    if (!user) { toast(<span>Please <a href={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}>sign in</a> to save items to your wishlist.</span>, 'info'); return; }
    const on = !wishlist.includes(productId);
    setWishlist((w) => (on ? [...w, productId] : w.filter((x) => x !== productId)));
    try { await api('/api/wishlist', { body: { productId, on } }); toast(on ? 'Saved to your wishlist' : 'Removed from your wishlist', 'ok'); }
    catch (e) { setWishlist((w) => (on ? w.filter((x) => x !== productId) : [...w, productId])); toast(e instanceof ApiError ? e.message : 'Could not update wishlist', 'err'); }
  }, [user, wishlist, toast]);

  const setCurrency = useCallback(async (c: 'PKR' | 'GBP') => { await api('/api/currency', { body: { currency: c } }); router.refresh(); }, [router]);
  const signOut = useCallback(async () => { await api('/api/auth/logout', { body: {} }); clearGuestCart(); window.location.href = '/'; }, []);
  const afterLogin = useCallback(() => { clearGuestCart(); }, []);

  // keep a local copy of the cart for crash recovery
  useEffect(() => { if (!user) backupCart(getGuestCart()); }, [user, cartCount]);

  const value = useMemo<Ctx>(() => ({ user, currency: initial.currency, cartCount, wishlist, toast, addToCart, setCartQty, setCount, toggleWish, setCurrency, signOut, afterLogin }),
    [user, initial.currency, cartCount, wishlist, toast, addToCart, setCartQty, toggleWish, setCurrency, signOut, afterLogin]);
  void isCustomer;

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : ''}`}>
            {t.kind === 'ok' ? <CheckCircle2 size={18} /> : t.kind === 'err' ? <AlertTriangle size={18} /> : <Info size={18} />}
            <div>{t.msg}</div>
          </div>
        ))}
      </div>
    </AppCtx.Provider>
  );
}
