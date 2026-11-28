import { ProductImage } from "./ProductImage";
import Logo from "./Logo";
import { siteImage } from "@/lib/photos";
export default function AuthShell({ title, sub, children, headline = "Your size, reserved the moment you order." }: { title: string; sub?: string; children: React.ReactNode; headline?: string }) {
  return (
    <div className="auth-wrap">
      <aside className="auth-side" aria-hidden="true"><div className="art"><ProductImage imageUrl={siteImage("auth")} sub="shoulder" name="account" seed="auth" /></div><div className="auth-logo"><Logo /></div><div className="txt"><span className="eyebrow">Maison Sole</span><h2 className="mt-1">{headline}</h2></div></aside>
      <div className="auth-main"><div className="auth-card"><h1 className="h1">{title}</h1>{sub && <p className="muted mt-1 mb-3">{sub}</p>}{children}</div></div>
    </div>
  );
}
