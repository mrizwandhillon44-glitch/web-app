import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { listUsers } from "@/lib/adminSettings";
import { plain } from "@/lib/util";
import UserManager from "@/components/UserManager";
export const metadata: Metadata = { title: "Users" };
export default async function Users() {
  const me = await pageStaff("/admin/users", "admin");
  return (<><div className="admin-top"><div><h1 className="h1">Users</h1><p className="muted sm">Staff follow the same password and lockout rules as customers. Staff can only use the functions their role allows.</p></div></div><UserManager users={plain(await listUsers())} meId={me.id} /></>);
}
