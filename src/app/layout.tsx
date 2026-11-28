import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import AppProvider from '@/components/AppProvider';
import { getSessionOnce } from '@/lib/auth';
import { getServerCart } from '@/lib/cart';
import { wishlistIds } from '@/lib/account';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { default: 'Maison Sole - Footwear, handbags & accessories for Pakistan and the UK', template: '%s | Maison Sole' },
  description: 'Shop ladies’ shoes, handbags and accessories with live stock, PKR and GBP pricing, cash on delivery in Pakistan and 14-day returns.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0D1014' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, jar] = await Promise.all([getSessionOnce(), cookies()]);
  const isCustomer = !user || user.role === 'customer';
  // Cart and wishlist are independent, so they are loaded together (one round trip to the database instead of two).
  const [cart, wishlist] = user && isCustomer ? await Promise.all([getServerCart(user.id), wishlistIds(user.id)]) : [[], [] as number[]];
  const currency: 'PKR' | 'GBP' = user && isCustomer ? (user.region === 'UK' ? 'GBP' : 'PKR') : jar.get('ms_cur')?.value === 'GBP' ? 'GBP' : 'PKR';
  return (
    <html lang="en">
      <body className="has-bottom-nav">
        <a className="skip-link" href="#main">Skip to content</a>
        <AppProvider initial={{
          user: user ? { id: user.id, fullName: user.fullName, email: user.email, role: user.role, region: user.region, emailVerified: user.emailVerified } : null,
          currency, cartCount: cart.reduce((a, c) => a + c.qty, 0), wishlist,
        }}>{children}</AppProvider>
      </body>
    </html>
  );
}
