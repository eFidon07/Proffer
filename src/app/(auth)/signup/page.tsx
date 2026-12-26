import type { Metadata } from "next";
import { AuthForm } from "@/features/landing/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return <AuthForm mode="signup" />;
}
