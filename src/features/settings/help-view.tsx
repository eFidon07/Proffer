"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { TicketThread, ticketStatus } from "@/components/ticket-thread";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Badge, PageHeader, Section } from "@/components/ui/misc";
import { Modal } from "@/components/ui/overlay";
import { now, timeAgoInline } from "@/lib/dates";
import type { Ticket } from "@/lib/types";
import { randomCode } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";

const faqs = [
  ["How do I put my logo on a quotation?", "Open Brand kit and upload it once. It appears on every template, draft and new quotation. To update one you have already sent, open it in the editor and choose Design, then Apply my brand."],
  ["Can a client accept without an account?", "Yes. They open the link, choose any optional items, and sign by typing or drawing their name."],
  ["What happens when I edit a quotation I have already sent?", "The same link shows the new version. The activity list records that you edited it after sending."],
  ["How do I save a PDF?", "Open the quotation, choose More actions, then Print or save PDF. Pick “Save as PDF” in the print window."],
  ["Can I change a quotation after it is accepted?", "No. It stays locked as a record of what was agreed. Make a copy and send that instead."],
];

export function HelpView() {
  const settings = useData("settings");
  const mine = useData("tickets").filter((t) => t.userEmail === settings.email);
  const put = useApp((s) => s.put);
  const [asking, setAsking] = useState(false);
  const [openId, setOpenId] = useState("");
  const current = mine.find((t) => t.id === openId);

  return (
    <>
      <PageHeader title="Help" actions={<Button onClick={() => setAsking(true)}><Plus /> Ask support</Button>} />
      <div className="grid gap-12 lg:grid-cols-[1fr_22rem]">
        <Section title="Common questions">
          <div className="border-t border-line">
            {faqs.map(([q, a]) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex list-none items-center justify-between gap-4 py-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">{q}<Plus aria-hidden className="size-4 shrink-0 text-muted transition-transform group-open:rotate-45" /></summary>
                <p className="max-w-prose pb-5 text-sm leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </Section>
        <Section title="Your requests">
          <ul className="border-t border-line">
            {mine.map((t) => (
              <li key={t.id} className="border-b border-line">
                <button type="button" onClick={() => setOpenId(t.id)} className="flex w-full items-start justify-between gap-3 py-3 text-left hover:bg-panel">
                  <span className="text-sm"><span className="block font-medium">{t.subject}</span><span className="text-[13px] text-muted">{t.id}, {timeAgoInline(t.createdAt)}</span></span>
                  <Badge tone={ticketStatus[t.status].tone}>{t.status === "waiting" ? "Answered" : ticketStatus[t.status].label}</Badge>
                </button>
              </li>
            ))}
            {!mine.length && <li className="py-4 text-sm text-muted">Questions you send to support appear here.</li>}
          </ul>
        </Section>
      </div>

      <Modal open={asking} onOpenChange={setAsking} title="Ask support" description="We reply by email and on this page.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const t: Ticket = {
              id: `TK-${randomCode(10).toUpperCase()}`,
              subject: String(f.get("subject")), category: f.get("category") as Ticket["category"], priority: "normal", status: "open",
              userName: settings.fullName, userEmail: settings.email, createdAt: now(),
              messages: [{ id: "1", from: "user", author: settings.fullName, text: String(f.get("text")), at: now() }],
            };
            void put("tickets", t).then((ok) => ok && toast.success("Request sent"));
            setAsking(false);
          }}
        >
          <Field label="Subject"><Input name="subject" required /></Field>
          <Field label="About"><Select name="category"><option>Question</option><option>Bug</option><option>Billing</option><option>Feature request</option></Select></Field>
          <Field label="Message"><Textarea name="text" rows={5} required /></Field>
          <div className="flex justify-end"><Button type="submit">Send request</Button></div>
        </form>
      </Modal>
      <Modal side open={!!current} onOpenChange={(o) => !o && setOpenId("")} title={current?.subject ?? ""} description={current?.id}>
        {current && <TicketThread ticket={current} as="user" author={settings.fullName} />}
      </Modal>
    </>
  );
}
