import Link from 'next/link';
import { Mail, Phone, MapPin } from 'lucide-react';
import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <span className="brand" style={{ color: '#fff' }}><Logo /></span>
            <p className="sm mt-2" style={{ maxWidth: '36ch' }}>Ladies&rsquo; footwear, handbags and accessories for customers in Pakistan and the United Kingdom. One live stock record for our stores and this website.</p>
            <div className="mt-3 sm col" style={{ gap: '.4rem' }}>
              <span className="row gap-2"><Mail size={15} aria-hidden="true" /> care@maisonsole.example</span>
              <span className="row gap-2"><Phone size={15} aria-hidden="true" /> +92 42 111 000 111</span>
              <span className="row gap-2"><MapPin size={15} aria-hidden="true" /> Lahore · Karachi · Islamabad · Manchester</span>
            </div>
          </div>
          <nav aria-label="Shop"><h4>Shop</h4>
            <Link href="/shop?category=shoes">Shoes</Link><Link href="/shop?category=handbags">Handbags</Link><Link href="/shop?category=accessories">Accessories</Link><Link href="/shop?sale=1">Sale</Link></nav>
          <nav aria-label="Account"><h4>Account</h4>
            <Link href="/account">My account</Link><Link href="/track-order">Track an order</Link><Link href="/account?tab=wishlist">Wishlist</Link><Link href="/register">Create account</Link></nav>
          <nav aria-label="Help"><h4>Help</h4>
            <Link href="/about#delivery">Delivery &amp; payment</Link><Link href="/about#returns">Returns</Link><Link href="/about#size-guide">Size guide</Link><Link href="/about#privacy">Privacy &amp; security</Link></nav>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} Maison Sole. Prices include tax.</span></div>
      </div>
    </footer>
  );
}
