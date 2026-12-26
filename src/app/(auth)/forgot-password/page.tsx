import type { Metadata } from "next";
import { AuthForm } from "@/features/landing/auth-form";

export const metadata: Metadata = { title: "Reset password" };

export default function Page() {
  return <AuthForm mode="forgot" />;
}
