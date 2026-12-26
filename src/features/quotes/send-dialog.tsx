"use client";

import { Copy, Mail, MessageCircle, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { formatDate } from "@/lib/dates";
import { formatMoney, totals } from "@/lib/money";
import { markSent, shareUrl } from "@/lib/quotes";
import type { Quote } from "@/lib/types";
import { useData } from "@/stores/app-store";

type Channel = "email" | "whatsapp" | "link";

export function SendDialog({ quote, open, onOpenChange }: { quote: Quote; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`Send ${quote.number}`} description={`${quote.title}, ${formatMoney(totals(quote).total, quote.currency)}`}>
      <SendForm quote={quote} done={() => onOpenChange(false)} />
    </Modal>
  );
}

function SendForm({ quote: q, done }: { quote: Quote; done: () => void }) {
  const brand = useData("brand");
  const platform = useData("platform");
  const url = shareUrl(q.id);
  const first = q.client.name.split(" ")[0];
  const [channel, setChannel] = useState<Channel>("email");
  const [to, setTo] = useState(q.client.email);
  const [phone, setPhone] = useState(q.client.phone);
  const [subject, setSubject] = useState(`Quotation ${q.number}: ${q.title}`);
  const [text, setText] = useState(
    `Hello${first ? ` ${first}` : ""},\n\nHere is our quotation for ${q.title}. You can read it, ask questions and accept it online. It is valid until ${formatDate(q.validUntil, "long")}.\n\n${brand.businessName}`,
  );
  const digits = phone.replace(/\D/g, "");

  async function send(how: string, ok: string) {
    if (await markSent(q, how)) toast.success(ok);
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
        if (channel === "email") void send(`Sent to ${to}`, "Quotation sent");
        if (channel === "whatsapp") {
          window.open(`https://wa.me/${digits}?text=${encodeURIComponent(`${text}\n\n${url}`)}`, "_blank", "noopener");
          void send(`Shared on WhatsApp with ${phone}`, "Opened in WhatsApp");
        }
        if (channel === "link")
          navigator.clipboard.writeText(url).then(
            () => send("Shared by link", "Link copied"),
            () => toast.error("The link could not be copied. Select it and copy it yourself."),
          );
      }}
    >
      <Segmented label="How to send" value={channel} onChange={setChannel} options={options} />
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
        <Field label="Message" hint="A link to the quotation is added at the end."><Textarea rows={7} required value={text} onChange={(e) => setText(e.target.value)} /></Field>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={done}>Cancel</Button>
        <Button type="submit">
          {channel === "email" ? <><Send /> Send quotation</> : channel === "whatsapp" ? <><MessageCircle /> Open WhatsApp</> : <><Copy /> Copy link</>}
        </Button>
      </div>
    </form>
  );
}
