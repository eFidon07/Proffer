"use client";

import { ChevronRight, Clock, MessageSquare, PencilLine, Plus } from "lucide-react";
import Link from "next/link";
import { Bars } from "@/components/charts/bars";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, Section, StatRow, StatusBadge, Table, Td, Th } from "@/components/ui/misc";
import { OlderQuotes } from "@/components/ui/paging";
import { daysUntil, stampFromNow, timeAgoInline } from "@/lib/dates";
import { formatMoney, statusOf, totals } from "@/lib/money";
import type { Quote } from "@/lib/types";
import { plural } from "@/lib/utils";
import { useCan, useData } from "@/stores/app-store";

const sum = (qs: Quote[]) => qs.reduce((s, q) => s + totals(q).total, 0);

export function DashboardView() {
  const all = useData("quotes").filter((q) => !q.archived);
  const { currency, fullName } = useData("settings");
  const can = useCan();
  const m = (n: number, compact = false) => formatMoney(n, currency, compact);

  // Money figures use the default currency only, since currencies cannot be added together.
  const inCurrency = all.filter((q) => q.currency === currency);
  const waiting = inCurrency.filter((q) => ["sent", "viewed"].includes(statusOf(q)));
  const won = inCurrency.filter((q) => q.status === "accepted");
  const decided = all.filter((q) => ["accepted", "declined", "expired"].includes(statusOf(q)));
  const wonAll = decided.filter((q) => q.status === "accepted");
  const since = stampFromNow(-30);
  const recentWon = won.filter((q) => (q.acceptance?.at ?? q.updatedAt) >= since);
  const daysToSign = wonAll.map((q) => (q.acceptance ? Math.max(0, (Date.parse(q.acceptance.at) - Date.parse(q.issueDate)) / 86_400_000) : 0));
  const avgDays = daysToSign.length ? daysToSign.reduce((a, b) => a + b, 0) / daysToSign.length : 0;
  const other = all.length - inCurrency.length;

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return {
      label: d.toLocaleString("en", { month: "short" }),
      values: [
        sum(inCurrency.filter((q) => q.status !== "draft" && q.issueDate.startsWith(key))),
        sum(won.filter((q) => (q.acceptance?.at ?? q.updatedAt).startsWith(key))),
      ],
    };
  });

  const tasks = [
    ...all.filter((q) => q.messages.at(-1)?.from === "client" && statusOf(q) !== "declined").map((q) => ({
      id: `m${q.id}`, icon: MessageSquare, href: `/quotes/${q.id}`, text: `${q.client.name || "Your client"} is waiting for an answer`, note: `${q.number}, ${q.title}`,
    })),
    ...all.filter((q) => ["sent", "viewed"].includes(statusOf(q)) && daysUntil(q.validUntil) <= 4).map((q) => {
      const left = daysUntil(q.validUntil);
      return { id: `e${q.id}`, icon: Clock, href: `/quotes/${q.id}`, text: `${q.title} expires ${left === 0 ? "today" : `in ${plural(left, "day")}`}`, note: `${q.number}, ${formatMoney(totals(q).total, q.currency)}` };
    }),
    ...all.filter((q) => can.edit && q.status === "draft").map((q) => ({
      id: `d${q.id}`, icon: PencilLine, href: `/quotes/${q.id}/edit`, text: `Finish ${q.title}`, note: `${q.number}, not sent yet`,
    })),
  ].slice(0, 5);

  if (!all.length)
    return (
      <>
        <PageHeader title={`Welcome, ${fullName.split(" ")[0]}`} />
        {can.edit ? (
          <EmptyState title="Create your first quotation" body="Set up your brand once, choose a template, and send something you are proud of." action={<div className="flex gap-2">{can.manage && <ButtonLink variant="secondary" href="/brand">Set up brand kit</ButtonLink>}<ButtonLink href="/quotes/new">New quotation</ButtonLink></div>} />
        ) : <EmptyState title="No quotations yet" body="Quotations your team creates appear here." />}
      </>
    );

  return (
    <>
      <PageHeader title={`Welcome back, ${fullName.split(" ")[0]}`} actions={can.edit && <ButtonLink href="/quotes/new" className="lg:hidden"><Plus /> New quotation</ButtonLink>} />

      <OlderQuotes />
      <StatRow
        stats={[
          { label: "Waiting for a reply", value: m(sum(waiting), true), note: plural(waiting.length, "quotation") },
          { label: "Won in the last 30 days", value: m(sum(recentWon), true), note: plural(recentWon.length, "quotation") },
          { label: "Win rate", value: decided.length ? `${Math.round((wonAll.length / decided.length) * 100)}%` : "None yet", note: `${wonAll.length} of ${decided.length} decided` },
          { label: "Average time to sign", value: daysToSign.length ? plural(Math.round(avgDays), "day") : "None yet", note: "From quotation date" },
        ]}
      />
      {other > 0 && <p className="mt-2 text-[13px] text-muted">Amounts include {currency} quotations only. {plural(other, "quotation")} in other currencies {other === 1 ? "is" : "are"} left out.</p>}

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_21rem]">
        <Section title="Sent and accepted" className="min-w-0">
          <div className="pt-2"><Bars label="Value of quotations sent and accepted per month" series={["Sent", "Accepted"]} data={months} format={(n) => m(n)} formatAxis={(n) => m(n, true)} /></div>
        </Section>
        <Section title="Next steps">
          {tasks.length ? (
            <ul className="border-t border-line">
              {tasks.map((t) => (
                <li key={t.id} className="border-b border-line">
                  <Link href={t.href} className="group flex items-center gap-3 py-3">
                    <t.icon aria-hidden className="size-4.5 shrink-0 text-brand-600" />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium group-hover:underline">{t.text}</span><span className="tabular block truncate text-[13px] text-muted">{t.note}</span></span>
                    <ChevronRight aria-hidden className="size-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">Nothing needs you right now.</p>}
        </Section>
      </div>

      <Section title="Recent quotations" className="mt-12" action={<Link href="/quotes" className="text-sm font-medium text-brand-700 underline underline-offset-2">See all</Link>}>
        <Table>
          <thead><tr><Th>Quotation</Th><Th className="hidden md:table-cell">Client</Th><Th>Status</Th><Th className="text-right">Total</Th></tr></thead>
          <tbody>
            {[...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6).map((q) => (
              <tr key={q.id} className="hover:bg-panel">
                <Td><Link href={`/quotes/${q.id}`} className="font-medium hover:underline">{q.title}</Link><div className="text-[13px] text-muted">{q.number}, {timeAgoInline(q.updatedAt)}</div></Td>
                <Td className="hidden md:table-cell">{q.client.name || "No client yet"}</Td>
                <Td><StatusBadge status={statusOf(q)} /></Td>
                <Td className="tabular text-right font-medium whitespace-nowrap">{formatMoney(totals(q).total, q.currency)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </>
  );
}
