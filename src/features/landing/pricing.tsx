import { Check } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { plans as starting } from "@/lib/content/plans";
import { features } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import type { Plan } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Prices come from the database, so an admin's change shows here too. */
async function CurrentPlans() {
  await connection();
  const { publicPlans } = await import("@/server/plans");
  return <Plans plans={await publicPlans()} />;
}

export function Pricing() {
  if (!process.env.NEXT_PUBLIC_API_URL) return <Plans plans={starting} />;
  // Holds the space without showing a price that may be out of date.
  return <Suspense fallback={<div className="invisible" aria-hidden><Plans plans={starting} /></div>}><CurrentPlans /></Suspense>;
}

function Plans({ plans }: { plans: Plan[] }) {
  const offered = plans.filter((p) => features.paidPlans || p.price === 0);
  return (
    <div className={cn("mt-10 grid border-y-2 border-brand-600", offered.length > 1 ? "md:grid-cols-3 md:divide-x md:divide-line" : "max-w-md")}>
      {offered.map((p) => (
        <div key={p.id} className="flex flex-col py-8 max-md:not-first:border-t max-md:not-first:border-line md:px-8 md:first:pl-0 md:last:pr-0">
          <h3 className="font-serif text-xl">{p.name}</h3>
          <p className="mt-1 text-[15px] text-muted">{p.blurb}</p>
          <p className="tabular mt-6 text-3xl font-semibold tracking-tight">{p.price ? formatMoney(p.price) : "Free"}{p.price > 0 && <span className="text-base font-normal tracking-normal text-muted"> per month</span>}</p>
          <ul className="mt-6 mb-8 space-y-2.5 text-[15px]">
            {[p.quotesPerMonth ? `${p.quotesPerMonth} quotations a month` : "Unlimited quotations", p.seats === 1 ? "One person" : `Up to ${p.seats} people`, ...p.features].map((f) => (
              <li key={f} className="flex gap-2.5"><Check aria-hidden className="mt-1 size-4 shrink-0 text-brand-600" />{f}</li>
            ))}
          </ul>
          <ButtonLink href="/signup" variant={p.id === "pro" ? "primary" : "secondary"} className="mt-auto">{p.price ? `Choose ${p.name}` : "Start free"}</ButtonLink>
        </div>
      ))}
    </div>
  );
}
