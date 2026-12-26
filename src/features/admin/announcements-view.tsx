"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { formatDate, now } from "@/lib/dates";
import type { Announcement } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";
import { audit } from "./audit";
import { planNames } from "./users-view";

export function AnnouncementsView() {
  const list = useData("announcements");
  const { put, remove } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const [open, setOpen] = useState(false);
  const audience = (a: Announcement["audience"]) => (a === "everyone" ? "everyone" : `${planNames[a]} users`);
  return (
    <>
      <PageHeader title="Announcements" description="A banner at the top of the user app. If several are live, people see the newest first." actions={<Button onClick={() => setOpen(true)}><Plus /> New announcement</Button>} />
      <ul className="border-t border-line">
        {list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-4 border-b border-line py-5">
            <div className="max-w-2xl">
              <h2 className="flex flex-wrap items-center gap-2 font-medium">{a.title} <Badge tone={a.live ? "good" : "neutral"}>{a.live ? "Live" : "Off"}</Badge>{a.tone === "warning" && <Badge tone="bad">Warning</Badge>}</h2>
              <p className="mt-1 text-sm text-muted">{a.body}</p>
              <p className="mt-2 text-[13px] text-muted">Shown to {audience(a.audience)}. Written {formatDate(a.createdAt)}.</p>
            </div>
            <div className="flex gap-1">
              <Button variant="secondary" size="sm" onClick={() => void put("announcements", { ...a, live: !a.live }).then((ok) => { if (ok) { audit("Settings", a.live ? "Stopped announcement" : "Published announcement", a.title); toast.success(a.live ? "Announcement stopped" : "Announcement published"); } })}>{a.live ? "Stop showing" : "Publish"}</Button>
              <Button variant="ghost" size="icon" className="size-8" aria-label={`Delete ${a.title}`} onClick={() => ask({ title: "Delete this announcement?", body: a.title, action: "Delete", danger: true, run: () => void remove("announcements", a.id) })}><Trash2 /></Button>
            </div>
          </li>
        ))}
      </ul>
      {!list.length && <EmptyState title="No announcements" body="Tell users about new features or planned maintenance." />}
      <Modal open={open} onOpenChange={setOpen} title="New announcement">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const a: Announcement = { id: uid("an"), title: String(f.get("title")).trim().replace(/\.$/, ""), body: String(f.get("body")).trim(), audience: f.get("audience") as Announcement["audience"], tone: f.get("tone") as Announcement["tone"], live: true, createdAt: now() };
            void put("announcements", a).then((ok) => { if (ok) { audit("Settings", "Published announcement", a.title); toast.success("Announcement published"); } });
            setOpen(false);
          }}
        >
          <Field label="Title" className="sm:col-span-2"><Input name="title" required maxLength={80} /></Field>
          <Field label="Message" className="sm:col-span-2"><Textarea name="body" required rows={3} maxLength={240} /></Field>
          <Field label="Show to"><Select name="audience"><option value="everyone">Everyone</option>{Object.entries(planNames).map(([k, v]) => <option key={k} value={k}>{v} users</option>)}</Select></Field>
          <Field label="Type"><Select name="tone"><option value="info">News</option><option value="warning">Warning</option></Select></Field>
          <div className="flex justify-end sm:col-span-2"><Button type="submit">Publish</Button></div>
        </form>
      </Modal>
      {dialog}
    </>
  );
}
