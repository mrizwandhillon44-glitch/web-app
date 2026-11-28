import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPriceCtx, getProduct } from "@/lib/catalogue";
import { getRules } from "@/lib/rules";
import { Crumbs } from "@/components/ui";
import ProductClient from "@/components/ProductClient";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProduct((await params).slug, await getPriceCtx());
  return { title: p?.name ?? "Product not found", description: p?.description };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const [ctx, { slug }, rules] = await Promise.all([getPriceCtx(), params, getRules()]);
  const p = await getProduct(slug, ctx);
  if (!p) notFound();
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Home" }, { href: "/shop", label: "Shop" }, { href: `/shop?category=${p.categorySlug}`, label: p.categoryName }, { href: `/shop?category=${p.categorySlug}&sub=${p.subSlug}`, label: p.subName }, { label: p.name }]} />
      <section className="section-sm"><div className="container">
        <ProductClient p={p} rules={{ returnDays: rules.returnDays, confirmHours: rules.confirmHours, maxQty: rules.limits.maxQtyPerVariant, low: rules.lowStockThreshold, codMax: rules.cod.maxOrderPkr, free: { PK: rules.delivery.PK[rules.delivery.PK.length - 1].below, UK: rules.delivery.UK[rules.delivery.UK.length - 1].below } }} />
      </div></section>
    </>
  );
}
