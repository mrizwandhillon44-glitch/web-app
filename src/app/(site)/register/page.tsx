import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import RegisterForm from "@/components/RegisterForm";
import { getSession } from "@/lib/auth";
export const metadata: Metadata = { title: "Create account" };
export default async function Register({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getSession()) redirect("/account");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "";
  return <AuthShell title="Create your account" sub="Registered customers can check out, track orders, save addresses and keep a wishlist." headline="Shop once, track every step."><RegisterForm next={safe} /></AuthShell>;
}
