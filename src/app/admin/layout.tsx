import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import AdminShell from "@/components/AdminShell";
export const metadata: Metadata = { title: { default: "Staff portal", template: "%s | Maison Sole staff" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await pageStaff("/admin");
  return <AdminShell role={u.role} name={u.fullName}>{children}</AdminShell>;
}
