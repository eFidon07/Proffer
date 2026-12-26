"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Bars, ShareBars } from "@/components/charts/bars";
import { PageHeader, Section, StatRow } from "@/components/ui/misc";
import { timeAgoInline } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { plural } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";

const count = (n: number) => n.toLocaleString("en");

export function OverviewView() {
  // The server writes the log, so fetch what was added since the last load.
  useEffect(() => void useApp.getState().load("admin", { silent: true }), []);
  const m = useData("metrics");
  const templates = useData("templates").filter((t) => !t.own);
  const reports = useData("reports").filter((r) => r.status === "open");
  const tickets = useData("tickets").filter((t) => t.status === "open");
  const failed = useData("payments").filter((p) => p.status === "failed");
  const audit = useData("audit");
  const queue = [
    { n: reports.length, text: `${plural(reports.length, "report")} to review`, href: "/admin/reports" },
    { n: tickets.length, text: `${plural(tickets.length, "support request")} to answer`, href: "/admin/support" },
    { n: failed.length, text: plural(failed.length, "failed payment"), href: "/admin/billing" },
  ].filter((x) => x.n);

  return (
    <>
      <PageHeader title="Overview" />
      <StatRow
        stats={[
          { label: "Users", value: count(m.totalUsers), note: `${count(m.newUsers)} joined in the last 30 days` },
          { label: "Quotations sent", value: count(m.quotesSent), note: "Last 30 days" },
          { label: "Revenue", value: formatMoney(m.revenue, "NGN", true), note: "Last 30 days" },
          { label: "Waiting for you", value: count(reports.length + tickets.length + failed.length), note: "Reports, support, payments" },
        ]}
      />
      <div className="mt-11 grid gap-12 lg:grid-cols-2">
        <Section title="Sign-ups"><Bars label="New sign-ups per week" series={["New users, by week starting"]} data={m.weekly.map((w) => ({ label: w.label, values: [w.signups] }))} format={count} height={180} /></Section>
        <Section title="Quotations"><Bars label="Quotations sent per week" series={["Quotations sent, by week starting"]} data={m.weekly.map((w) => ({ label: w.label, values: [w.quotes] }))} format={count} height={180} /></Section>
      </div>
      <div className="mt-12 grid gap-12 lg:grid-cols-3">
        <Section title="Needs attention">
          <ul className="border-t border-line">
            {queue.map((q) => (
              <li key={q.href} className="border-b border-line"><Link href={q.href} className="flex items-center justify-between py-3.5 text-sm font-medium hover:underline">{q.text}<ChevronRight aria-hidden className="size-4 text-muted" /></Link></li>
            ))}
            {!queue.length && <li className="py-4 text-sm text-muted">All clear.</li>}
          </ul>
        </Section>
        <Section title="Most used templates">
          <ShareBars rows={[...templates].sort((a, b) => b.uses - a.uses).slice(0, 5).map((t) => ({ label: t.name, value: t.uses, display: count(t.uses) }))} />
        </Section>
        <Section title="Recent admin actions" action={<Link href="/admin/audit" className="text-sm font-medium text-brand-700 underline underline-offset-2">See all</Link>}>
          <ul className="border-t border-line text-sm">
            {audit.slice(0, 5).map((a) => <li key={a.id} className="border-b border-line py-2.5">{a.action}: {a.target}<span className="block text-[13px] text-muted">{a.actor}, {timeAgoInline(a.at)}</span></li>)}
          </ul>
        </Section>
      </div>
    </>
  );
}
