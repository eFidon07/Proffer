"use client";

import { CircleAlert, Copy, Mail, MessageCircle, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Segmented, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { dayFromNow, formatDate } from "@/lib/dates";
import { formatMoney, statusOf, totals } from "@/lib/money";
import { markSent, shareUrl } from "@/lib/quotes";
import { sendProblems } from "@/lib/send-check";
import type { Quote } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";

/** The client has it already and can still accept it. */
const isReminder = (q: Quote) => ["sent", "viewed"].includes(statusOf(q));

type Channel = "email" | "whatsapp" | "link";

/** `editing` means the quotation is already open in the editor behind this window. */
export function SendDialog({ quote, editing = false, open, onOpenChange, onRenewed }: { quote: Quote; editing?: boolean; open: boolean; onOpenChange: (o: boolean) => void; onRenewed?: () => void }) {
  const problems = sendProblems(quote);
  if (problems.length)
    return (
      <Modal open={open} onOpenChange={onOpenChange} title="Not ready to send yet" description={`Finish ${quote.number} first, so your client gets everything they need.`}>
        <ul className="space-y-3 text-sm">
          {problems.map((p) => <li key={p} className="flex gap-2.5"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />{p}</li>)}
        </ul>
        <div className="mt-6 flex justify-end">
          {editing ? <Button onClick={() => onOpenChange(false)}>Keep editing</Button> : <ButtonLink href={`/quotes/${quote.id}/edit`}>Edit quotation</ButtonLink>}
        </div>
      </Modal>
    );
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`${isReminder(quote) ? "Remind your client about" : "Send"} ${quote.number}`} description={`${quote.title}, ${formatMoney(totals(quote).total, quote.currency)}`}>
      <SendForm quote={quote} done={() => onOpenChange(false)} onRenewed={onRenewed} />
    </Modal>
  );
}

function SendForm({ quote: q, done, onRenewed }: { quote: Quote; done: () => void; onRenewed?: () => void }) {
  const kit = useData("brand");
  const brand = q.brand ?? kit;
  const { validityDays } = useData("settings");
  const platform = useData("platform");
  const url = shareUrl(q.id);
  const first = q.client.name.split(" ")[0];
  const [channel, setChannel] = useState<Channel>("email");
  const [to, setTo] = useState(q.client.email);
  const [phone, setPhone] = useState(q.client.phone);
  const [subject, setSubject] = useState(`${isReminder(q) ? "Reminder: quotation" : "Quotation"} ${q.number}: ${q.title}`);
  // An expired quotation cannot be accepted, so it needs a new date before it goes out again.
  const [expired] = useState(statusOf(q) === "expired");
  const [validUntil, setValidUntil] = useState(expired ? dayFromNow(validityDays) : q.validUntil);
  const [reminder] = useState(isReminder(q));
  const [typed, setTyped] = useState<string | null>(null);
  const text =
    typed ??
    `Hello${first ? ` ${first}` : ""},\n\n${reminder ? "This is a reminder about" : "Here is"} our quotation for ${q.title}. You can read it, ask questions and accept it online. It is valid until ${formatDate(validUntil, "long")}.\n\n${brand.businessName}`;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function email() {
    setBusy(true);
    setError("");
    try {
      const sent = await api.emailQuote(q.id, { to, subject, message: text, validUntil: expired ? validUntil : undefined });
      useApp.getState().receive("quotes", sent);
      toast.success(reminder ? "Reminder sent" : "Quotation sent");
      if (expired) onRenewed?.();
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const unpriced = q.items.filter((i) => i.price === 0).length;
  const digits = phone.replace(/\D/g, "");

  async function send(how: string, ok: string) {
    if (await markSent(q, how, expired ? validUntil : undefined)) {
      toast.success(ok);
      if (expired) onRenewed?.();
    }
    done();
  }

  const options: { value: Channel; label: React.ReactNode }[] = [
    { value: "email", label: <><Mail className="size-4" /> Email</> },
    ...(platform.whatsappSharing ? [{ value: "whatsapp" as const, label: <><MessageCircle className="size-4" /> WhatsApp</> }] : []),
    { value: "link", label: <><Copy className="size-4" /> Link</> },
  ];

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (channel === "email") void email();
        if (channel === "whatsapp") {
          window.open(`https://wa.me/${digits}?text=${encodeURIComponent(`${text}\n\n${url}`)}`, "_blank", "noopener");
          void send(`Shared on WhatsApp with ${phone}`, "Opened in WhatsApp");
        }
        if (channel === "link")
          // Browsers only offer the clipboard on https and localhost.
          (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(
            () => send("Shared by link", "Link copied"),
            () => toast.error("The link could not be copied. Select it and copy it yourself."),
          );
      }}
    >
      {unpriced > 0 && <p role="note" className="rounded-md bg-canary-50 px-3.5 py-3 text-sm">{unpriced === 1 ? "1 item has" : `${unpriced} items have`} no price, so your client sees {formatMoney(0, q.currency)}.</p>}
      <Segmented label="How to send" value={channel} onChange={setChannel} options={options} />
      {expired && (
        <Field label="New valid until date" hint={`This quotation expired on ${formatDate(q.validUntil, "long")}. Your client can accept it again once it has a new date.`}>
          <Input type="date" required min={dayFromNow(0)} value={validUntil} onChange={(e) => e.target.value && setValidUntil(e.target.value)} />
        </Field>
      )}
      {channel === "email" && (
        <>
          <Field label="To"><Input type="email" required value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Subject"><Input required value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        </>
      )}
      {channel === "whatsapp" && (
        <Field label="WhatsApp number" hint="Include the country code, for example +234">
          <Input type="tel" required pattern="[+\d\s\-\(\)]{8,}" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      )}
      {channel === "link" ? (
        <Field label="Client link" hint="Anyone with this link can open the quotation. Copying it marks the quotation as sent.">
          <Input readOnly value={url} onFocus={(e) => e.target.select()} />
        </Field>
      ) : (
        <Field label="Message" hint="A link to the quotation is added at the end."><Textarea rows={7} required value={text} onChange={(e) => setTyped(e.target.value)} /></Field>
      )}
      {error && channel === "email" && <p role="alert" className="rounded-md bg-danger-soft px-3.5 py-3 text-sm break-words text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={done}>Cancel</Button>
        <Button type="submit" disabled={busy}>
          {channel === "email" ? <><Send /> {busy ? "Sending" : reminder ? "Send reminder" : "Send quotation"}</> : channel === "whatsapp" ? <><MessageCircle /> Open WhatsApp</> : <><Copy /> Copy link</>}
        </Button>
      </div>
    </form>
  );
}
