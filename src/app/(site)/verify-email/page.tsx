import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import VerifyClient from "@/components/VerifyClient";
export const metadata: Metadata = { title: "Verify email" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <AuthShell title="Verifying your email"><VerifyClient token={token ?? ""} /></AuthShell>;
}
