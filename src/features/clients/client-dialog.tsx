"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { now } from "@/lib/dates";
import type { Client } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp } from "@/stores/app-store";

export function ClientDialog({ open, onOpenChange, client, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; client?: Client; onSaved?: (c: Client) => void }) {
  const put = useApp((s) => s.put);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={client ? "Edit client" : "Add client"}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const v = (k: string) => String(f.get(k) ?? "").trim();
          const next: Client = {
            id: client?.id ?? uid("cl"), createdAt: client?.createdAt ?? now(),
            name: v("name"), company: v("company"), email: v("email"), phone: v("phone"), address: v("address"), note: v("note"),
          };
          void put("clients", next).then((ok) => ok && toast.success(client ? "Client updated" : "Client added"));
          onSaved?.(next);
          onOpenChange(false);
        }}
      >
        <Field label="Contact name"><Input name="name" required defaultValue={client?.name} autoComplete="off" /></Field>
        <Field label="Company"><Input name="company" defaultValue={client?.company} autoComplete="off" /></Field>
        <Field label="Email"><Input name="email" type="email" required defaultValue={client?.email} autoComplete="off" /></Field>
        <Field label="Phone"><Input name="phone" type="tel" defaultValue={client?.phone} autoComplete="off" /></Field>
        <Field label="Address" className="sm:col-span-2"><Textarea name="address" rows={2} defaultValue={client?.address} /></Field>
        <Field label="Private note" hint="Not shown to the client" className="sm:col-span-2"><Textarea name="note" rows={2} defaultValue={client?.note} /></Field>
        <div className="flex justify-end sm:col-span-2"><Button type="submit">{client ? "Save changes" : "Add client"}</Button></div>
      </form>
    </Modal>
  );
}
