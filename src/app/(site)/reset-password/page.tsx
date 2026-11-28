import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import ResetForm from "@/components/ResetForm";
export const metadata: Metadata = { title: "Choose a new password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <AuthShell title="Choose a new password" sub="Use at least 8 characters with upper case, lower case and a number."><ResetForm token={token ?? ""} /></AuthShell>;
}
