import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { listCategoriesAdmin } from "@/lib/adminCatalog";
import { plain } from "@/lib/util";
import CategoryManager from "@/components/CategoryManager";
export const metadata: Metadata = { title: "Categories" };
export default async function Categories() {
  await pageStaff("/admin/categories", "admin");
  return (<><div className="admin-top"><div><h1 className="h1">Categories</h1><p className="muted sm">Variant attributes: shoes use size + colour, handbags colour + material, accessories colour (belts also size).</p></div></div><CategoryManager cats={plain(await listCategoriesAdmin())} /></>);
}
