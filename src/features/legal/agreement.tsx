import Link from "next/link";

const link = "font-medium text-brand-700 underline";

/** Shown wherever an account is created. The server stores which version was agreed to. */
export function Agreement({ action }: { action: string }) {
  return (
    <p className="text-[13px] text-muted">
      By choosing “{action}” you agree to the <Link href="/terms" target="_blank" className={link}>Terms</Link> and the <Link href="/privacy" target="_blank" className={link}>Privacy Policy</Link>.
    </p>
  );
}
