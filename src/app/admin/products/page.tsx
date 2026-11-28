import Link from "next/link";
import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { listAdminProducts } from "@/lib/adminCatalog";
import { fmt } from "@/lib/money";
import { plain } from "@/lib/util";
import ProductStatusSelect from "@/components/ProductStatusSelect";
export const metadata: Metadata = { title: "Products" };
export default async function Products() {
  await pageStaff("/admin/products", "admin");
  const rows = plain(await listAdminProducts());
  return (
    <>
      <div className="admin-top"><div><h1 className="h1">Products</h1><p className="muted sm">Create, edit, hide and discontinue products. Hidden and discontinued products disappear from the storefront immediately.</p></div><Link href="/admin/products/new" className="btn btn-dark">New product</Link></div>
      <div className="panel"><div className="table-wrap"><table className="tbl"><thead><tr><th>Product</th><th>Category</th><th className="num">Price</th><th className="num">Sale</th><th className="num">Variants</th><th className="num">Available</th><th>Status</th><th /></tr></thead>
        <tbody>{rows.map((p: any) => <tr key={p.id}><td><strong>{p.name}</strong><br /><span className="xs muted mono">{p.code}</span></td><td>{p.category}<br /><span className="xs muted">{p.subcategory}</span></td><td className="num">{fmt(p.price_pkr, "PKR")}</td><td className="num">{p.sale_price_pkr ? fmt(p.sale_price_pkr, "PKR") : "–"}</td><td className="num">{p.variants}</td><td className="num">{p.available}</td>
          <td><ProductStatusSelect id={p.id} status={p.status} /></td><td><Link className="link bold" href={`/admin/products/${p.id}`}>Edit</Link></td></tr>)}</tbody></table></div></div>
    </>
  );
}
