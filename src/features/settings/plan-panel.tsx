"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import type { PlanState } from "@/lib/api/types";
import { formatDate, now } from "@/lib/dates";
import { features } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import type { PlanId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";

const show = ({ plan, billing }: PlanState) =>
  useApp.setState(({ data }) => ({ data: { ...data, billing, settings: { ...data.settings, plan } } }));

/** Tells someone who has just come back from the payment page how it went. */
function usePaymentResult(reference: string | undefined) {
  const router = useRouter();
  const asked = useRef("");
  useEffect(() => {
    if (!reference || asked.current === reference) return;
    asked.current = reference;
    void (async () => {
      try {
        // Bank transfers can take a few seconds to arrive.
        for (let i = 0; i < 5; i++) {
          const result = await api.confirmPayment(reference);
          show(result);
          if (result.status === "paid") {
            toast.success("Payment received. Thank you.");
            break;
          }
          if (result.status === "failed") {
            toast.error("The payment was not completed", { description: "You can try again whenever you like." });
            break;
          }
          if (i === 4) toast.info("Your payment is still being processed", { description: "Your plan changes as soon as it arrives. You can leave this page." });
          else await new Promise((r) => setTimeout(r, 3000));
        }
      } catch (e) {
        toast.error("We could not check your payment", { description: (e as Error).message });
      }
      router.replace("/settings?tab=plan", { scroll: false });
    })();
  }, [reference, router]);
}

export function PlanPanel({ payment }: { payment?: string }) {
  const { plan: currentId } = useData("settings");
  const billing = useData("billing");
  const owner = useData("me").access === "Owner";
  const all = useData("plans");
  const plans = all.filter((p) => features.paidPlans || p.id === currentId);
  const { ask, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  usePaymentResult(payment);

  const current = all.find((p) => p.id === currentId)!;
  const paid = billing && !billing.trial ? billing : null;
  const active = !!paid && paid.paidUntil > now();
  const until = billing ? formatDate(billing.paidUntil, "long") : "";
  const next = all.find((p) => p.id === billing?.nextPlan);

  async function pay(plan: PlanId) {
    setBusy(true);
    try {
      const { url } = await api.startCheckout(plan);
      window.location.assign(url);
    } catch (e) {
      toast.error("The payment page could not be opened", { description: (e as Error).message });
      setBusy(false);
    }
  }
  async function move(plan: PlanId, done: string) {
    setBusy(true);
    try {
      show(await api.changePlan(plan));
      toast.success(done);
    } catch (e) {
      toast.error("Your plan was not changed", { description: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <>
      {features.paidPlans && billing && (
        <div className={cn("mb-6 flex flex-wrap items-center justify-between gap-4 rounded-md px-4 py-3.5 text-sm", billing.pastDue || (paid && !active) ? "bg-danger-soft" : "bg-panel")}>
          <p className="max-w-xl">
            {billing.trial ? `Your ${current.name} trial ends on ${until}. After that you move to Free, unless you choose a plan.`
              : next ? `You move to ${next.name} on ${until}. Until then you keep everything in ${current.name}.`
              : billing.pastDue ? `We could not charge ${billing.card}. We will try again over the next few days. To keep ${current.name} without waiting, pay another way.`
              : billing.card ? `${current.name} renews by itself. We charge ${billing.card} on or just before ${until}.`
              : active ? `${current.name} is paid until ${until}. ${billing.method} payments cannot renew by themselves, so pay again before then to keep it.`
              : `Your paid time ended on ${until}. Pay for another month to keep ${current.name}.`}
          </p>
          {owner && paid && (
            next && active ? <Button variant="secondary" disabled={busy} onClick={() => void move(currentId, `You are staying on ${current.name}`)}>Keep {current.name}</Button>
              : <Button variant={billing.card && !billing.pastDue ? "secondary" : "primary"} disabled={busy} onClick={() => void pay(next?.id ?? currentId)}>{billing.card && !billing.pastDue ? "Pay next month now" : "Pay for another month"}</Button>
          )}
        </div>
      )}
      <div className={cn("grid border-y border-line", plans.length > 1 ? "md:grid-cols-3 md:divide-x md:divide-line" : "max-w-md")}>
        {plans.map((p) => {
          const on = p.id === currentId;
          // Someone on a trial, or on a plan an admin gave them, can still choose to pay for it.
          const down = p.price < current.price;
          return (
            <div key={p.id} className={cn("flex flex-col p-6 max-md:border-b max-md:border-line", on && "bg-brand-50")}>
              <h2 className="flex items-center gap-2 font-serif text-lg">{p.name} {on && <Badge tone="brand">{billing?.trial ? "Your trial" : "Your plan"}</Badge>}</h2>
              <p className="mt-1 text-sm text-muted">{p.blurb}</p>
              <p className="tabular mt-4 text-2xl font-semibold">{p.price ? formatMoney(p.price) : "Free"}{p.price > 0 && <span className="text-sm font-normal text-muted"> per month</span>}</p>
              <ul className="mt-4 mb-6 space-y-2 text-sm">
                <Feature>{p.quotesPerMonth ? `${p.quotesPerMonth} quotations a month` : "Unlimited quotations"}</Feature>
                <Feature>{p.seats === 1 ? "One person" : `Up to ${p.seats} people`}</Feature>
                {p.features.map((f) => <Feature key={f}>{f}</Feature>)}
              </ul>
              {features.paidPlans && owner && (on ? billing?.trial : p.price > 0 || paid) && (
                <Button
                  className="mt-auto"
                  variant={down ? "secondary" : "primary"}
                  disabled={busy || billing?.nextPlan === p.id && !billing.trial}
                  onClick={() => active && down
                    ? ask({
                      title: `Move to ${p.name}?`,
                      body: `You keep ${current.name} until ${until}, because you have paid for it. ${p.price ? `After that you pay ${formatMoney(p.price)} a month.` : "After that nothing more is charged."} If your team has more people than ${p.name} includes, only you will be able to make changes.`,
                      action: `Move to ${p.name}`,
                      run: () => void move(p.id, `You move to ${p.name} on ${until}`),
                    })
                    : p.price === 0
                      ? void move(p.id, "You will move to Free")
                      : ask({
                        title: `${on ? "Keep" : "Move to"} ${p.name}?`,
                        body: `${active ? `You pay ${formatMoney(p.price)} for a month from today, less what is left of the time you already paid for.` : `You pay ${formatMoney(p.price)} for a month from today.`} If you pay by card, it renews every month until you move to Free. You pay on Paystack's secure page.`,
                        action: "Go to payment",
                        run: () => void pay(p.id),
                      })}
                >
                  {on ? `Keep ${p.name}` : billing?.nextPlan === p.id && !billing.trial ? `Starts ${formatDate(billing.paidUntil)}` : `Choose ${p.name}`}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {features.paidPlans && !owner && <p className="mt-4 text-sm text-muted">Only the owner of this business can change the plan.</p>}
      {dialog}
    </>
  );
}

const Feature = ({ children }: { children: React.ReactNode }) => <li className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />{children}</li>;
