import Link from "next/link";
import { Logo } from "@/components/ui/misc";
import { formatDate } from "@/lib/dates";
import { site } from "@/lib/site";

/** The company details, or a visible gap where one is still missing. */
export const legal = {
  company: site.legal.company || "[registered company name]",
  registration: site.legal.registration || "[registration number]",
  address: site.legal.address || "[business address]",
  privacyContact: site.legal.privacyContact || "[name of the responsible person]",
  dataCountries: site.legal.dataCountries || "[countries where your services keep data]",
  backupDays: site.legal.backupDays ? `${site.legal.backupDays} days` : "[number of days your backups are kept]",
  emailProvider: site.legal.emailProvider || "[email provider]",
};

export function LegalPage({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" aria-label={`${site.name} home`}><Logo /></Link>
          <nav aria-label="Legal" className="flex gap-5 text-sm font-medium">
            <Link href="/terms" className="hover:underline">Terms</Link>
            <Link href="/privacy" className="hover:underline">Privacy</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        {!site.legal.reviewed && (
          <p role="note" className="mb-10 rounded-md bg-canary-100 px-4 py-3 text-sm">This is a draft. A lawyer has not checked it yet, and the details in [brackets] are still to be filled in.</p>
        )}
        <h1 className="font-serif text-3xl leading-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm text-muted">Last updated {formatDate(site.legal.updated, "long")}</p>
        <p className="mt-6 text-[17px] leading-relaxed">{lead}</p>
        <div className="[&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_li]:mt-2 [&_p]:mt-4 [&_p]:leading-relaxed [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:leading-relaxed">{children}</div>
      </main>
    </>
  );
}

export function Part({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-11 scroll-mt-6">
      <h2 className="font-serif text-xl">{title}</h2>
      {children}
    </section>
  );
}

/** Becomes a list on phones, where columns would be too narrow to read. */
export function LegalTable({ head, rows }: { head: [string, string, string]; rows: [string, string, string][] }) {
  return (
    <div role="table" className="mt-5 border-y border-line text-sm">
      <div role="row" className="hidden gap-5 py-3 font-medium sm:grid sm:grid-cols-3">{head.map((h) => <span role="columnheader" key={h}>{h}</span>)}</div>
      {rows.map((r) => (
        <div role="row" key={r[0]} className="grid gap-x-5 gap-y-1.5 border-t border-line py-4 leading-relaxed sm:grid-cols-3 sm:py-3">
          {r.map((c, i) => <span role="cell" key={head[i]} className={i ? "" : "font-medium"}>{i > 0 && <span className="text-muted sm:hidden">{head[i]}: </span>}{c}</span>)}
        </div>
      ))}
    </div>
  );
}

export const Contact = () => <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
