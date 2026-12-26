"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Field, NumberInput } from "@/components/ui/field";
import { PageHeader, Section, Switch } from "@/components/ui/misc";
import { SaveBar } from "@/features/settings/save-bar";
import { features } from "@/lib/features";
import { currencies } from "@/lib/money";
import type { CurrencyCode, Platform } from "@/lib/types";
import { useApp, useData } from "@/stores/app-store";

export function PlatformView() {
  const saved = useData("platform");
  const setRecord = useApp((s) => s.setRecord);
  const [edits, setEdits] = useState<Partial<Platform>>({});
  const p = { ...saved, ...edits };
  const set = (x: Partial<Platform>) => setEdits((e) => ({ ...e, ...x }));
  const toggle = (key: "signupsOpen" | "maintenance" | "requireEmailVerification" | "drawnSignatures" | "whatsappSharing" | "clientMessages", label: string, hint?: string) => (
    <Switch label={label} hint={hint} checked={p[key]} onChange={(v) => set({ [key]: v })} />
  );
  return (
    <>
      <PageHeader title="Platform settings" />
      <div className="max-w-2xl space-y-11">
        <Section title="Access">
          <div className="divide-y divide-line border-y border-line [&>*]:py-3.5">
            {toggle("signupsOpen", "Allow new sign-ups", "Turn off to accept invited users only")}
            {toggle("requireEmailVerification", "Verify email before sending", "People must confirm their address before they can email a quotation. Turning this off invites spam.")}
            {toggle("maintenance", "Maintenance mode", "Users can read but not edit. Client links keep working.")}
          </div>
        </Section>
        <Section title="Features">
          <div className="divide-y divide-line border-y border-line [&>*]:py-3.5">
            {toggle("drawnSignatures", "Drawn signatures", "Clients can draw as well as type their name")}
            {toggle("clientMessages", "Client questions", "Clients can ask questions from the quotation page")}
            {toggle("whatsappSharing", "WhatsApp sharing", "Adds WhatsApp to the Send window")}
          </div>
        </Section>
        <Section title="Business">
          {features.paidPlans && <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Free trial (days)" hint="New accounts start on Pro for this long, without a card. 0 turns trials off."><NumberInput value={p.trialDays} onValue={(trialDays) => set({ trialDays })} /></Field>
          </div>}
          <fieldset>
            <legend className="mb-3 text-[13px] font-medium">Currencies users can choose</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(currencies) as CurrencyCode[]).map((c) => (
                <label key={c} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input type="checkbox" className="size-4 accent-brand-600" checked={p.currencies.includes(c)} disabled={p.currencies.length === 1 && p.currencies[0] === c} onChange={(e) => set({ currencies: e.target.checked ? [...p.currencies, c] : p.currencies.filter((x) => x !== c) })} />
                  {currencies[c]}
                </label>
              ))}
            </div>
          </fieldset>
        </Section>
      </div>
      <SaveBar
        dirty={JSON.stringify(p) !== JSON.stringify(saved)}
        onReset={() => setEdits({})}
        onSave={() => void setRecord("platform", p).then((ok) => { if (ok) { setEdits({}); toast.success("Settings saved"); } })}
      />
    </>
  );
}
