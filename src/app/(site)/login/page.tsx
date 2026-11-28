import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import LoginForm from "@/components/LoginForm";
import { getSession } from "@/lib/auth";
export const metadata: Metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const u = await getSession();
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "";
  if (u) redirect(safe || (u.role === "customer" ? "/account" : "/admin"));
  return <AuthShell title="Welcome back" sub="Sign in to check out, track orders and manage your wishlist."><LoginForm next={safe} /></AuthShell>;
}
