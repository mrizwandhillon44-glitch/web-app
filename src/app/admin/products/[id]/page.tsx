import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { getAdminProduct, listCategoriesAdmin } from "@/lib/adminCatalog";
import { plain } from "@/lib/util";
import ProductForm from "@/components/ProductForm";
export const metadata: Metadata = { title: "Edit product" };
export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await pageStaff("/admin/products", "admin");
  const { id } = await params;
  const cats = await listCategoriesAdmin();
  const product = id === "new" ? null : await getAdminProduct(Number(id));
  if (id !== "new" && !product) notFound();
  return (
    <>
      <div className="admin-top"><div><Link href="/admin/products" className="link-arrow xs">← All products</Link><h1 className="h1 mt-1">{product ? product.name : "New product"}</h1></div></div>
      <ProductForm product={plain(product)} categories={plain(cats).map((c: any) => ({ name: c.name, subs: c.subs.map((x: any) => ({ id: x.id, name: x.name })) }))} />
    </>
  );
}
