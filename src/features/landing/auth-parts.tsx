"use client";

import { useState, type ReactNode, type SubmitEvent } from "react";
import { Field, Input } from "@/components/ui/field";

export const linkClass = "font-medium text-brand-700 underline";

export const AuthHeading = ({ title, lead }: { title: string; lead: ReactNode }) => (
  <>
    <h1 className="font-serif text-3xl leading-tight">{title}</h1>
    <p className="mt-2 text-muted">{lead}</p>
  </>
);

/** Replaces a form once it has done its job, or when its link does not work. */
export const AuthMessage = ({ title, body, children }: { title: string; body: ReactNode; children?: ReactNode }) => (
  <div role="status">
    <AuthHeading title={title} lead={body} />
    {children && <div className="mt-6">{children}</div>}
  </div>
);

export const FormError = ({ children }: { children?: string }) =>
  children ? <p role="alert" className="rounded-md bg-danger-soft px-3.5 py-3 text-sm text-danger">{children}</p> : null;

/** Runs a form request, blocks double submits and keeps the error message to show. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return {
    busy,
    error,
    submit: (run: (value: (name: string) => string) => Promise<void>) => async (e: SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy) return;
      const f = new FormData(e.currentTarget);
      setBusy(true);
      setError("");
      try {
        // Passwords are sent exactly as typed. Other fields lose stray spaces.
        await run((name) => (name === "password" ? String(f.get(name) ?? "") : String(f.get(name) ?? "").trim()));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      } finally {
        setBusy(false);
      }
    },
  };
}

/** Password and repeat. The browser blocks the form until they match. */
export function NewPasswordFields({ label = "Password" }: { label?: string }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [left, setLeft] = useState(false);
  const differs = again !== "" && again !== password;
  return (
    <>
      <Field label={label} hint="At least 8 characters">
        <Input name="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Repeat password" error={left && differs ? "The two passwords do not match." : undefined}>
        <Input
          name="repeat"
          type="password"
          required
          autoComplete="new-password"
          value={again}
          ref={(el) => el?.setCustomValidity(differs ? "The two passwords do not match." : "")}
          aria-invalid={left && differs}
          onChange={(e) => setAgain(e.target.value)}
          onBlur={() => setLeft(true)}
        />
      </Field>
    </>
  );
}
