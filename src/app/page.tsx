import { Check, Eye, MessageSquare, Send } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/misc";
import { Pricing } from "@/features/landing/pricing";
import { PaperStack } from "@/features/landing/paper-stack";
import { RebrandDemo } from "@/features/landing/rebrand-demo";
import { features } from "@/lib/features";
import { site } from "@/lib/site";

const journey = [
  { icon: Send, title: "You send it", body: "By email, WhatsApp or a link. Your client does not need an account." },
  { icon: Eye, title: "They open it", body: "You get an email straight away, so you know when to follow up." },
  { icon: MessageSquare, title: "They ask or adjust", body: "Questions stay with the quotation. Clients tick optional items and watch the total change." },
  { icon: Check, title: "They sign", body: `${features.paidPlans ? "Typed, or drawn on paid plans," : "Typed or drawn,"} on a phone or a laptop. The signed copy is locked for both of you.` },
];

const benefits = [
  ["Five layouts, any brand", "Letterhead, banner, side column, ledger and statement. Your content moves between them without rework."],
  ["Drag, hide and reorder", "Add timelines, payment schedules, images and terms, then put them in the order you want."],
  ["A catalogue that types for you", "Save the items you quote often and add them in two clicks."],
  ["Discount, tax and deposits", "Worked out as you type, in naira, cedis, Kenyan shillings, rand, US dollars, pounds or euros."],
  ["Reminders", features.paidPlans ? "A polite nudge to clients who have not replied. Send it yourself, or let a paid plan do it for you." : "A polite nudge to clients who have not replied, sent for you."],
  ["Saves and steps back", "Your work saves by itself while you edit, and you can undo as you go."],
];

export default function LandingPage() {
  return (
    <>
      <div className="overflow-hidden bg-brand-900 text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" aria-label={`${site.name} home`}><Logo light /></Link>
          <nav aria-label="Main" className="flex items-center gap-1 text-sm font-medium sm:gap-6">
            <a href="#templates" className="hidden hover:underline md:inline">Templates</a>
            <a href="#features" className="hidden hover:underline md:inline">Features</a>
            <a href="#pricing" className="hidden hover:underline md:inline">Pricing</a>
            <Link href="/login" className="px-2 py-2 hover:underline">Sign in</Link>
            <ButtonLink href="/signup" variant="canary" className="max-sm:hidden">Create account</ButtonLink>
          </nav>
        </header>
        <section className="mx-auto grid max-w-6xl items-center gap-x-12 gap-y-14 px-5 pt-12 sm:px-8 lg:h-[39rem] lg:grid-cols-[1.05fr_1fr] lg:pt-0">
          <div className="lg:pb-14">
            <h1 className="font-serif text-4xl leading-[1.15] sm:text-5xl xl:text-[3.5rem]">Quotations that look like your business</h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-brand-100">Start from a finished quotation, make it yours in minutes, and know the moment your client opens it.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/signup" size="lg" variant="canary">Create a quotation</ButtonLink>
              <a href="#templates" className="inline-flex h-12 items-center rounded-md border border-brand-300 px-6 font-medium hover:bg-white/10">See the templates</a>
            </div>
          </div>
          <PaperStack className="max-h-120 w-full max-w-xl self-start max-lg:mx-auto lg:mt-14 lg:max-h-none" />
        </section>
      </div>

      <main>
        <section id="templates" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8 sm:py-28">
          <h2 className="max-w-xl font-serif text-3xl leading-tight sm:text-4xl">Already written. Now make them yours.</h2>
          <p className="mt-4 mb-9 max-w-xl text-[17px] text-muted">Each template is a real quotation with items, terms and prices to edit. Pick a colour and watch all four change.</p>
          <RebrandDemo />
        </section>

        <section className="bg-canary-100">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <h2 className="max-w-xl font-serif text-3xl leading-tight sm:text-4xl">From sent to signed on one page</h2>
            <ol className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
              {journey.map((s, i) => (
                <li key={s.title} className="relative">
                  {i < journey.length - 1 && <span aria-hidden className="absolute top-5.5 left-14 hidden h-px w-[calc(100%-2.5rem)] bg-ink/30 lg:block" />}
                  <span aria-hidden className="grid size-11 place-items-center rounded-full bg-brand-600 text-white"><s.icon className="size-5" /></span>
                  <h3 className="mt-5 font-serif text-lg">{s.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="mx-auto grid max-w-6xl scroll-mt-6 gap-10 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[20rem_1fr]">
          <h2 className="font-serif text-3xl leading-tight sm:text-4xl">Less time on the document</h2>
          <dl className="border-t-2 border-brand-600">
            {benefits.map(([t, b]) => (
              <div key={t} className="grid gap-x-8 gap-y-1 border-b border-line py-5 sm:grid-cols-[15rem_1fr]"><dt className="font-medium">{t}</dt><dd className="text-muted">{b}</dd></div>
            ))}
          </dl>
        </section>

        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-6 px-5 pb-20 sm:px-8 sm:pb-28">
          <h2 className="font-serif text-3xl leading-tight sm:text-4xl">Pricing</h2>
          <Pricing />
        </section>
      </main>

      <footer className="bg-brand-900 text-brand-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-10 text-sm sm:px-8">
          <Logo light />
          <nav aria-label="Footer" className="flex flex-wrap gap-6">
            <Link href="/login" className="hover:underline">Sign in</Link>
            <Link href="/signup" className="hover:underline">Create account</Link>
            <a href={`mailto:${site.supportEmail}`} className="hover:underline">Contact</a>
            <Link href="/terms" className="hover:underline">Terms</Link>
            <Link href="/privacy" className="hover:underline">Privacy</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
