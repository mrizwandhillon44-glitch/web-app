import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="section"><div className="container center-text" style={{ maxWidth: 560 }}>
      <p className="eyebrow">Error 404</p><h1 className="h1 mt-1">We can&rsquo;t find that page</h1>
      <p className="muted mt-2">The page may have moved, or the product may no longer be available.</p>
      <div className="row center wrap mt-3"><Link href="/shop" className="btn btn-dark">Browse the shop</Link><Link href="/" className="btn btn-soft">Go home</Link></div>
    </div></main>
  );
}
