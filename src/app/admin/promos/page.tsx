import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { listPromos } from "@/lib/adminSettings";
import { plain } from "@/lib/util";
import PromoManager from "@/components/PromoManager";
export const metadata: Metadata = { title: "Promo codes" };
export default async function Promos() {
  await pageStaff("/admin/promos", "admin");
  return (<><div className="admin-top"><div><h1 className="h1">Promo codes</h1><p className="muted sm">One code per order. Percentage or fixed amount (PKR, converted for GBP orders). Not valid on sale items.</p></div></div><PromoManager promos={plain(await listPromos())} /></>);
}
