import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import ForgotForm from "@/components/ForgotForm";
export const metadata: Metadata = { title: "Forgot password" };
export default function Page() { return <AuthShell title="Reset your password" sub="Enter your email and we will send a reset link. It expires after 30 minutes."><ForgotForm /></AuthShell>; }
