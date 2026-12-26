"use client";

import {
  Archive, ArchiveRestore, Bell, Check, Copy, Eye, FilePlus2, LayoutTemplate, MessageSquare, MoreHorizontal, Pencil, Printer, Send, Trash2, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/quote/sheet";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { EmptyState, PageHeader, Section, StatusBadge } from "@/components/ui/misc";
import { Menu, MenuItem, MenuSeparator, Modal, useConfirm } from "@/components/ui/overlay";
import { daysUntil, formatDate, formatDateTime, now } from "@/lib/dates";
import { isBasic } from "@/lib/features";
import { formatMoney, statusOf, totals } from "@/lib/money";
import { activity, duplicateQuote, saveAsTemplate } from "@/lib/quotes";
import type { ActivityKind, Quote } from "@/lib/types";
import { cn, plural, uid } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";
import { SendDialog } from "./send-dialog";

const icons: Record<ActivityKind, LucideIcon> = {
  created: FilePlus2, edited: Pencil, sent: Send, viewed: Eye, accepted: Check, declined: X, message: MessageSquare, reminder: Bell,
};

export function QuoteView({ id }: { id: string }) {
  const q = useData("quotes").find((x) => x.id === id);
  if (!q) return <EmptyState title="This quotation no longer exists" body="It may have been deleted." action={<ButtonLink href="/quotes">All quotations</ButtonLink>} />;
  return <Detail q={q} />;
}

function Detail({ q }: { q: Quote }) {
  const kit = useData("brand");
  const brand = q.brand ?? kit;
  const { put, remove } = useApp.getState();
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const [sending, setSending] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [reply, setReply] = useState("");
  const can = useCan();
  const basic = isBasic(useData("settings").plan);
  const status = statusOf(q);
  const open = status !== "accepted" && status !== "declined";
  const waiting = status === "sent" || status === "viewed";
  const left = daysUntil(q.validUntil);
  const sentAt = q.activity.find((a) => a.kind === "sent")?.at;

  const close = (to: "accepted" | "declined") =>
    put("quotes", {
      ...q,
      status: to,
      // The business is recording this, so it must never look like the client's own signature.
      acceptance: to === "accepted" ? { name: brand.businessName, at: now(), mode: "manual" } : undefined,
      activity: [activity(to, `Marked as ${to} by you`), ...q.activity],
      updatedAt: now(),
    });

  return (
    <>
      <PageHeader
        title={q.title}
        description={<span className="flex flex-wrap items-center gap-x-3 gap-y-2"><StatusBadge status={status} /> {q.number}{q.client.name && <> for {q.client.name}</>}</span>}
        actions={
          <>
            {can.edit && open && <ButtonLink variant="secondary" href={`/quotes/${q.id}/edit`}><Pencil /> Edit</ButtonLink>}
            {can.edit && open && <Button onClick={() => setSending(true)}>{waiting ? <><Bell /> Send reminder</> : <><Send /> Send</>}</Button>}
            <Menu trigger={<Button variant="secondary" className="px-3" aria-label="More actions"><MoreHorizontal /></Button>}>
              <MenuItem href={`/q/${q.id}?preview=1`} target="_blank"><Eye /> Open client view</MenuItem>
              <MenuItem href={`/q/${q.id}?preview=1&print=1`} target="_blank"><Printer /> Print or save PDF</MenuItem>
              {can.edit && <>
              <MenuItem onClick={() => void duplicateQuote(q).then((c) => c && router.push(`/quotes/${c.id}/edit`))}><Copy /> Duplicate</MenuItem>
              <MenuItem onClick={() => {
                if (basic) return void toast.info("Saving templates is part of Pro", { action: { label: "See plans", onClick: () => router.push("/settings?tab=plan") } });
                setName(q.title);
                setNaming(true);
              }}><LayoutTemplate /> Save as template</MenuItem>
              {open && status !== "draft" && (
                <>
                  <MenuSeparator />
                  <MenuItem
                    onClick={() => ask({
                      title: `Mark ${q.number} as accepted?`,
                      body: "Use this when your client agreed some other way, such as by phone. The quotation will say that you marked it, not that they signed. It is then locked for good.",
                      action: "Mark as accepted",
                      run: () => void close("accepted"),
                    })}
                  ><Check /> Mark as accepted</MenuItem>
                  <MenuItem onClick={() => void close("declined")}><X /> Mark as declined</MenuItem>
                </>
              )}
              <MenuSeparator />
              <MenuItem onClick={() => void put("quotes", { ...q, archived: !q.archived }).then((ok) => ok && toast.success(q.archived ? "Restored" : "Archived"))}>
                {q.archived ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}
              </MenuItem>
              {/* Accepted quotations are a record of what was agreed, so they can be archived but not deleted. */}
              {status !== "accepted" && <MenuItem
                danger
                onClick={() =>
                  ask({
                    title: `Delete ${q.number}?`,
                    body: "This removes the quotation and its history, and the client link stops working. It cannot be undone.",
                    action: "Delete", danger: true,
                    run: () => { router.push("/quotes"); void remove("quotes", q.id).then((ok) => ok && toast.success(`Deleted ${q.number}`)); },
                  })
                }
              >
                <Trash2 /> Delete
              </MenuItem>}
              </>}
            </Menu>
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 bg-brand-50 p-4 sm:p-8">
          <Sheet content={q} meta={q} brand={brand} />
        </div>

        <div className="space-y-9">
          <dl className="space-y-3 border-y border-line py-5 text-sm">
            <Row label="Total"><span className="tabular text-lg font-semibold">{formatMoney(totals(q).total, q.currency)}</span></Row>
            <Row label="Sent">{sentAt ? formatDate(sentAt) : "Not yet"}</Row>
            <Row label="Opened">{q.views ? plural(q.views, "time") : "Not yet"}</Row>
            <Row label="Valid until">
              {formatDate(q.validUntil)}
              {waiting && <span className={cn("block text-[13px]", left <= 3 ? "font-medium text-danger" : "text-muted")}>{left === 0 ? "Last day today" : `${plural(left, "day")} left`}</span>}
            </Row>
          </dl>

          {q.declineReason && <Section title="Why they declined"><p className="bg-rose-50 p-4 text-sm">{q.declineReason}</p></Section>}

          <Section title="Conversation">
            {q.messages.length > 0 && (
              <ul className="mb-4 space-y-3">
                {q.messages.map((m) => (
                  <li key={m.id} className={cn("p-3 text-sm", m.from === "client" ? "bg-canary-50" : "ml-6 bg-brand-50")}>
                    <p className="mb-1 text-[13px] text-muted">{m.author}, {formatDateTime(m.at)}</p>
                    <p className="whitespace-pre-line">{m.text}</p>
                  </li>
                ))}
              </ul>
            )}
            {status === "draft" ? (
              <p className="text-sm text-muted">Questions from your client appear here after you send.</p>
            ) : !can.edit ? (
              !q.messages.length && <p className="text-sm text-muted">No questions yet.</p>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reply.trim()) return;
                  void put("quotes", { ...q, messages: [...q.messages, { id: uid("ms"), from: "business", author: brand.businessName, text: reply.trim(), at: now() }] });
                  setReply("");
                }}
              >
                <Textarea aria-label="Reply to client" placeholder="Write to your client" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />
                <Button type="submit" variant="secondary" size="sm" disabled={!reply.trim()}>Send message</Button>
              </form>
            )}
          </Section>

          <Section title="Activity">
            <ol>
              {q.activity.map((a, i) => {
                const Icon = icons[a.kind];
                return (
                  <li key={a.id} className="relative flex gap-3 pb-5 text-sm">
                    {i < q.activity.length - 1 && <span aria-hidden className="absolute top-7 bottom-0 left-3 w-px bg-line" />}
                    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700"><Icon className="size-3.5" /></span>
                    <span>{a.text}<span className="block text-[13px] text-muted">{formatDateTime(a.at)}</span></span>
                  </li>
                );
              })}
            </ol>
          </Section>

          {q.internalNote && <Section title="Private note"><p className="text-sm whitespace-pre-line">{q.internalNote}</p></Section>}
          {q.clientId && <Link href={`/clients?open=${q.clientId}`} className="text-sm font-medium text-brand-700 underline">All work with {q.client.name}</Link>}
        </div>
      </div>

      <SendDialog quote={q} open={sending} onOpenChange={setSending} />
      <Modal open={naming} onOpenChange={setNaming} title="Save as template" description="Use this quotation as a starting point for others. Client details are left out.">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void saveAsTemplate(q, name.trim()).then((ok) => ok && toast.success("Template saved"));
            setNaming(false);
          }}
        >
          <Field label="Template name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <div className="flex justify-end"><Button type="submit">Save template</Button></div>
        </form>
      </Modal>
      {dialog}
    </>
  );
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4"><dt className="text-muted">{label}</dt><dd className="text-right">{children}</dd></div>
);
