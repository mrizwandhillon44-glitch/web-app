import type { Metadata } from "next";
import { Crumbs } from "@/components/ui";
import CartClient from "@/components/CartClient";
export const metadata: Metadata = { title: "Your bag" };
export default function CartPage() {
  return (<><Crumbs items={[{ href: "/", label: "Home" }, { label: "Your bag" }]} />
    <section className="section-sm"><div className="container"><CartClient /></div></section></>);
}
