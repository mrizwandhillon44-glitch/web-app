import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageUser } from "@/lib/auth";
import { listAddresses } from "@/lib/account";
import { plain } from "@/lib/util";
import { Crumbs } from "@/components/ui";
import CheckoutClient from "@/components/CheckoutClient";
export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await pageUser("/checkout");
  if (user.role !== "customer") redirect("/admin");
  const addresses = await listAddresses(user.id);
  return (<><Crumbs items={[{ href: "/", label: "Home" }, { href: "/cart", label: "Bag" }, { label: "Checkout" }]} />
    <section className="section-sm"><div className="container">
      <CheckoutClient user={{ fullName: user.fullName, mobile: user.mobile, region: user.region, emailVerified: user.emailVerified }} addresses={plain(addresses)} />
    </div></section></>);
}
