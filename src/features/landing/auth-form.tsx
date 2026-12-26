"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Agreement } from "@/features/legal/agreement";
import { auth } from "@/lib/api/auth";
import { site } from "@/lib/site";
import { AuthHeading, AuthMessage, FormError, linkClass, useSubmit } from "./auth-parts";

type Mode = "login" | "signup" | "forgot" | "admin";

const copy: Record<Mode, { title: string; lead: string; action: string }> = {
  login: { title: "Sign in", lead: "Pick up where you left off.", action: "Sign in" },
  signup: { title: "Create your account", lead: "Your first five quotations each month are free.", action: "Create account" },
  forgot: { title: "Reset your password", lead: "We will email you a link that works for one hour.", action: "Send reset link" },
  admin: { title: "Admin sign in", lead: `For ${site.name} staff.`, action: "Sign in" },
};

/** The page someone wanted before they were asked to sign in. Only pages on this site are allowed. */
function nextPage() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return null;
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search : null;
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [sentTo, setSentTo] = useState("");
  const { busy, error, submit } = useSubmit();
  const c = copy[mode];

  if (sentTo)
    return (
      <AuthMessage title="Check your email" body={`If ${sentTo} has an account, a reset link is on its way.`}>
        <Link href="/login" className={linkClass}>Back to sign in</Link>
      </AuthMessage>
    );

  return (
    <>
      <AuthHeading title={c.title} lead={c.lead} />
      <form
        className="mt-8 space-y-4"
        onSubmit={submit(async (v) => {
          if (mode === "forgot") {
            await auth.requestPasswordReset(v("email"));
            return setSentTo(v("email"));
          }
          if (mode === "signup") await auth.signUp({ name: v("name"), business: v("business"), email: v("email"), password: v("password") });
          else await auth.signIn({ email: v("email"), password: v("password"), admin: mode === "admin" });
          router.push(mode === "signup" ? "/brand" : (nextPage() ?? (mode === "admin" ? "/admin" : "/dashboard")));
        })}
      >
        {mode === "signup" && (
          <>
            <Field label="Full name"><Input name="name" required autoComplete="name" /></Field>
            <Field label="Business name"><Input name="business" required autoComplete="organization" /></Field>
          </>
        )}
        <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
        {mode !== "forgot" && (
          <Field label="Password" hint={mode === "signup" ? "At least 8 characters" : undefined}>
            <Input name="password" type="password" required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          </Field>
        )}
        {mode === "login" && <Link href="/forgot-password" className="inline-block text-sm font-medium text-brand-700 underline">Forgot your password?</Link>}
        {mode === "signup" && <Agreement action={c.action} />}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "One moment" : c.action}</Button>
      </form>
      {mode === "login" && <p className="mt-6 text-sm text-muted">New here? <Link href="/signup" className={linkClass}>Create an account</Link></p>}
      {mode === "signup" && <p className="mt-6 text-sm text-muted">Already have an account? <Link href="/login" className={linkClass}>Sign in</Link></p>}
      {mode === "forgot" && <p className="mt-6 text-sm"><Link href="/login" className={linkClass}>Back to sign in</Link></p>}
    </>
  );
}
