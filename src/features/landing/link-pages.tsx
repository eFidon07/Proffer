"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Agreement } from "@/features/legal/agreement";
import { auth, isBadLink, type Invitation } from "@/lib/api/auth";
import { AuthHeading, AuthMessage, FormError, NewPasswordFields, linkClass, useSubmit } from "./auth-parts";

/* The three pages that people reach from an email. Each takes its token from the address. */

export function ResetPassword({ token }: { token: string }) {
  const [state, setState] = useState<"form" | "done" | "bad">(token ? "form" : "bad");
  const { busy, error, submit } = useSubmit();

  if (state === "bad")
    return (
      <AuthMessage title="This link no longer works" body="Reset links work once, for one hour. Ask for a new one and use the latest email.">
        <ButtonLink href="/forgot-password" size="lg" className="w-full">Get a new link</ButtonLink>
      </AuthMessage>
    );
  if (state === "done")
    return (
      <AuthMessage title="Password changed" body="Use your new password next time you sign in.">
        <ButtonLink href="/login" size="lg" className="w-full">Sign in</ButtonLink>
      </AuthMessage>
    );
  return (
    <>
      <AuthHeading title="Set a new password" lead="Choose one you do not use anywhere else." />
      <form
        className="mt-8 space-y-4"
        onSubmit={submit(async (v) => {
          try {
            await auth.resetPassword({ token, password: v("password") });
            setState("done");
          } catch (e) {
            if (!isBadLink(e)) throw e;
            setState("bad");
          }
        })}
      >
        <NewPasswordFields label="New password" />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "One moment" : "Change password"}</Button>
      </form>
    </>
  );
}

/**
 * Confirming takes a click on purpose. Many email scanners open links before the person does,
 * which would use up the token.
 */
export function ConfirmEmail({ token }: { token: string }) {
  const [state, setState] = useState<"ask" | "done" | "bad">(token ? "ask" : "bad");
  const [sentTo, setSentTo] = useState("");
  const { busy, error, submit } = useSubmit();

  if (sentTo) return <AuthMessage title="Check your email" body={`If ${sentTo} still needs confirming, a new link is on its way.`} />;
  if (state === "done")
    return (
      <AuthMessage title="Email confirmed" body="You can now send quotations to your clients.">
        <ButtonLink href="/dashboard" size="lg" className="w-full">Go to your dashboard</ButtonLink>
      </AuthMessage>
    );
  if (state === "bad")
    return (
      <>
        <AuthHeading title={token ? "This link no longer works" : "Confirm your email"} lead={token ? "It may have expired or been used already. Get a new one below." : "Enter your email and we will send you a link."} />
        <form
          key="resend"
          className="mt-8 space-y-4"
          onSubmit={submit(async (v) => {
            await auth.resendConfirmation(v("email"));
            setSentTo(v("email"));
          })}
        >
          <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
          <FormError>{error}</FormError>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "One moment" : "Send a new link"}</Button>
        </form>
        <p className="mt-6 text-sm text-muted">Already confirmed? <Link href="/login" className={linkClass}>Sign in</Link></p>
      </>
    );
  return (
    <>
      <AuthHeading title="Confirm your email" lead="One click, and you can start sending quotations." />
      <form
        key="confirm"
        className="mt-8 space-y-4"
        onSubmit={submit(async () => {
          try {
            await auth.confirmEmail(token);
            setState("done");
          } catch (e) {
            if (!isBadLink(e)) throw e;
            setState("bad");
          }
        })}
      >
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "One moment" : "Confirm my email"}</Button>
      </form>
    </>
  );
}

const roleText = { Editor: "You will be able to create and send quotations.", Viewer: "You will be able to read quotations, but not change them." };

export function AcceptInvitation({ token }: { token: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<{ state: "loading" } | { state: "bad" } | { state: "failed" } | { state: "ready"; invite: Invitation }>({ state: token ? "loading" : "bad" });
  const [attempt, setAttempt] = useState(0);
  const { busy, error, submit } = useSubmit();

  useEffect(() => {
    if (!token) return;
    let live = true;
    auth.getInvitation(token).then(
      (invite) => live && setLoad({ state: "ready", invite }),
      (e) => live && setLoad({ state: isBadLink(e) ? "bad" : "failed" }),
    );
    return () => {
      live = false;
    };
  }, [token, attempt]);

  if (load.state === "loading")
    return (
      <div role="status" aria-label="Loading your invitation" className="animate-pulse">
        <div className="h-9 w-64 rounded-sm bg-line" />
        <div className="mt-3 h-5 w-48 rounded-sm bg-panel" />
        <div className="mt-8 space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-sm bg-panel" />)}</div>
      </div>
    );
  if (load.state === "failed")
    return (
      <AuthMessage title="Your invitation could not load" body="Check your connection, then try again.">
        <Button size="lg" className="w-full" onClick={() => { setLoad({ state: "loading" }); setAttempt((n) => n + 1); }}>Try again</Button>
      </AuthMessage>
    );
  if (load.state === "bad")
    return (
      <AuthMessage title="This invitation no longer works" body="It may have expired, been withdrawn or been used already. Ask the person who invited you to send another.">
        <p className="text-sm text-muted">Already joined? <Link href="/login" className={linkClass}>Sign in</Link></p>
      </AuthMessage>
    );

  const { invite } = load;
  return (
    <>
      <AuthHeading
        title={invite.role ? `Join ${invite.business}` : "Set up your account"}
        lead={invite.role ? roleText[invite.role] : `Your account for ${invite.business} is ready. Choose a password to open it.`}
      />
      <form
        className="mt-8 space-y-4"
        onSubmit={submit(async (v) => {
          try {
            await auth.acceptInvitation({ token, name: v("name"), password: v("password") });
          } catch (e) {
            if (!isBadLink(e)) throw e;
            return setLoad({ state: "bad" });
          }
          router.replace(invite.role ? "/dashboard" : "/brand");
        })}
      >
        <Field label="Email" hint="The invitation is for this address."><Input type="email" value={invite.email} readOnly autoComplete="username" className="bg-panel" /></Field>
        <Field label="Full name"><Input name="name" required defaultValue={invite.name} autoComplete="name" /></Field>
        <NewPasswordFields />
        <Agreement action={invite.role ? "Join the team" : "Open my account"} />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "One moment" : invite.role ? "Join the team" : "Open my account"}</Button>
      </form>
    </>
  );
}
