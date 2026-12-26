"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { formatDateTime, now } from "@/lib/dates";
import type { Ticket } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { useApp } from "@/stores/app-store";

export const ticketStatus = {
  open: { label: "Open", tone: "warn" },
  waiting: { label: "Waiting for user", tone: "info" },
  resolved: { label: "Resolved", tone: "good" },
} as const;

/** Support conversation, used by both the user and the admin side. */
export function TicketThread({ ticket: t, as, author, onReply }: { ticket: Ticket; as: "user" | "admin"; author: string; onReply?: () => void }) {
  const put = useApp((s) => s.put);
  const [text, setText] = useState("");
  return (
    <div className="space-y-4 text-sm">
      {t.messages.map((m) => (
        <div key={m.id} className={cn("p-3.5", m.from === as ? "ml-8 bg-brand-50" : "mr-8 bg-canary-50")}>
          <p className="mb-1 text-[13px] text-muted">{m.author}, {formatDateTime(m.at)}</p>
          <p className="leading-relaxed whitespace-pre-line">{m.text}</p>
        </div>
      ))}
      <form
        className="space-y-2 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void put("tickets", { ...t, status: as === "admin" ? "waiting" : "open", messages: [...t.messages, { id: uid("tm"), from: as, author, text: text.trim(), at: now() }] });
          setText("");
          onReply?.();
        }}
      >
        <Textarea aria-label="Reply" placeholder="Write a reply" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex justify-end"><Button type="submit" disabled={!text.trim()}>Send reply</Button></div>
      </form>
    </div>
  );
}
