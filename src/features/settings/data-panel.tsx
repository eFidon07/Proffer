"use client";

import { Download, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { auth } from "@/lib/api/auth";
import { site } from "@/lib/site";
import { saveFile } from "@/lib/utils";
import { useData } from "@/stores/app-store";

export const downloadData = (name: string, userId?: string) =>
  api.exportData(userId).then(
    (file) => { saveFile(name, file); },
    (e: Error) => { toast.error("The file could not be made", { description: e.message }); },
  );

/** Lets people take their data away, or remove it, without asking anyone. */
export function DataPanel() {
  const me = useData("me");
  const business = useData("brand").businessName;
  const others = useData("team").length - 1;
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const owner = me.access === "Owner";
  return (
    <section className="mt-10 max-w-2xl">
      <h2 className="font-serif text-[17px]">Your data</h2>
      <p className="mt-2 text-sm text-muted">
        {owner ? "The file holds your account, quotations, clients, catalogue, templates, payments and images." : `The file holds your account details. ${business}'s quotations and clients belong to its owner.`}{" "}
        Our <Link href="/privacy" className="font-medium text-brand-700 underline">Privacy Policy</Link> says what we keep and why.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant="secondary" disabled={busy}
          onClick={() => { setBusy(true); void downloadData(`${site.name.toLowerCase()}-data.json`).finally(() => setBusy(false)); }}
        ><Download /> {busy ? "Preparing" : "Download my data"}</Button>
        <Button variant="danger" onClick={() => { setError(""); setOpen(true); }}><Trash2 /> Delete my account</Button>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Delete your account?" description="This cannot be undone.">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            auth.deleteAccount(String(new FormData(e.currentTarget).get("password"))).then(
              async () => {
                await auth.signOut().catch(() => undefined); // Clears the cookie. The session is already gone.
                window.location.replace("/");
              },
              (err: Error) => { setError(err.message); setBusy(false); },
            );
          }}
        >
          {owner ? (
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>{business} and all its quotations, clients and templates are deleted, <strong>including accepted quotations</strong>.</li>
              <li>Links you sent to clients stop working.</li>
              {others > 0 && <li>Your team loses access to {business}.</li>}
              <li>A paid plan ends now, without a refund for the days left. You are not charged again.</li>
            </ul>
          ) : <p className="text-sm">You lose access to {business}. The quotations you worked on stay with the business.</p>}
          <p className="text-sm">Download your data first if you may need it.</p>
          <Field label="Your password" error={error}><Input name="password" type="password" required autoComplete="current-password" /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={busy}>{busy ? "Deleting" : "Delete my account"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
