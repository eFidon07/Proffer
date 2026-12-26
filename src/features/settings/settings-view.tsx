"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, Select } from "@/components/ui/field";
import { Badge, OwnerOnlyNote, PageHeader, Switch, Table, TabPanel, Tabs, Td, Th } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/overlay";
import { auth } from "@/lib/api/auth";
import { features, isBasic } from "@/lib/features";
import { currencies } from "@/lib/money";
import type { CurrencyCode, Settings, TeamMember } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp, useCan, useData } from "@/stores/app-store";
import { DataPanel } from "./data-panel";
import { PlanPanel } from "./plan-panel";
import { SaveBar } from "./save-bar";

const tabs = [
  { value: "profile", label: "Profile" },
  { value: "defaults", label: "Quotation defaults" },
  { value: "notifications", label: "Notifications" },
  { value: "team", label: "Team" },
  { value: "plan", label: "Plan" },
] as const;
type Tab = (typeof tabs)[number]["value"];

export function SettingsView({ initialTab, payment }: { initialTab?: string; payment?: string }) {
  const saved = useData("settings");
  const platform = useData("platform");
  const { setRecord } = useApp.getState();
  const can = useCan();
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t.value === initialTab)?.value ?? "profile");
  // Only edited fields are held here, so changes saved elsewhere are never overwritten.
  const [edits, setEdits] = useState<Partial<Settings>>({});
  const s = { ...saved, ...edits };
  const set = (p: Partial<Settings>) => setEdits((x) => ({ ...x, ...p }));

  return (
    <>
      <PageHeader title="Settings" />
      <Tabs value={tab} onChange={setTab} tabs={[...tabs]}>
        <TabPanel value="profile">
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Field label="Full name"><Input value={s.fullName} onChange={(e) => set({ fullName: e.target.value })} /></Field>
            <Field label="Role"><Input value={s.role} onChange={(e) => set({ role: e.target.value })} /></Field>
            <Field label="Email" className="sm:col-span-2"><Input type="email" value={s.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          </div>
          <PasswordForm />
          <DataPanel />
        </TabPanel>

        <TabPanel value="defaults">
          {!can.manage && <OwnerOnlyNote />}
          <fieldset disabled={!can.manage} className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <legend className="sr-only">Quotation defaults</legend>
            <Field label="Currency" hint="For new quotations and catalogue items. The ones you already have keep their own currency." className="sm:col-span-2">
              <Select value={s.currency} onChange={(e) => set({ currency: e.target.value as CurrencyCode })}>
                {platform.currencies.map((c) => <option key={c} value={c}>{currencies[c]}</option>)}
              </Select>
            </Field>
            <Field label="Tax name"><Input value={s.taxLabel} onChange={(e) => set({ taxLabel: e.target.value })} /></Field>
            <Field label="Tax rate (%)"><NumberInput max={100} value={s.taxRate} onValue={(taxRate) => set({ taxRate })} /></Field>
            <Field label="Valid for (days)"><NumberInput min={1} value={s.validityDays} onValue={(validityDays) => set({ validityDays })} /></Field>
            <div />
            <Field label="Number prefix"><Input value={s.numberPrefix} onChange={(e) => set({ numberPrefix: e.target.value })} /></Field>
            <Field label="Next number" hint={`Your next quotation will be ${s.numberPrefix}${s.nextNumber}`}><NumberInput min={1} value={s.nextNumber} onValue={(n) => set({ nextNumber: Math.floor(n) })} /></Field>
          </fieldset>
        </TabPanel>

        <TabPanel value="notifications">
          <div className="max-w-2xl divide-y divide-line [&>*]:py-3">
            {([
              ["viewed", "A client opens a quotation", ""],
              ["accepted", "A client accepts or declines", ""],
              ["message", "A client asks a question", ""],
              ["expiring", "A quotation is about to expire", "Two days before the validity date"],
              ["product", "Product news", "At most once a month"],
            ] as const).map(([k, label, hint]) => (
              <Switch key={k} label={label} hint={hint || undefined} checked={s.notify[k]} onChange={(v) => set({ notify: { ...s.notify, [k]: v } })} />
            ))}
          </div>
          {can.manage && <div className="max-w-2xl">
            <h2 className="mt-9 mb-3 font-serif text-[17px]">Client reminders</h2>
            {isBasic(saved.plan) ? (
              <p className="text-sm text-muted">Emailing clients who have not replied is part of Pro. <button type="button" className="font-medium text-brand-700 underline" onClick={() => setTab("plan")}>See the plans</button></p>
            ) : (
              <>
                <Switch label="Remind clients who have not replied" hint="A short email with a link back to the quotation" checked={s.reminders.enabled} onChange={(enabled) => set({ reminders: { ...s.reminders, enabled } })} />
                {s.reminders.enabled && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field label="Days after sending"><NumberInput min={1} value={s.reminders.afterDays} onValue={(afterDays) => set({ reminders: { ...s.reminders, afterDays } })} /></Field>
                    <Field label="Days before it expires"><NumberInput value={s.reminders.beforeExpiryDays} onValue={(beforeExpiryDays) => set({ reminders: { ...s.reminders, beforeExpiryDays } })} /></Field>
                  </div>
                )}
              </>
            )}
          </div>}
        </TabPanel>

        <TabPanel value="team"><TeamPanel /></TabPanel>
        <TabPanel value="plan"><PlanPanel payment={payment} /></TabPanel>
      </Tabs>
      {tab !== "team" && tab !== "plan" && (
        <SaveBar
          dirty={JSON.stringify(s) !== JSON.stringify(saved)}
          onReset={() => setEdits({})}
          onSave={() => void setRecord("settings", s).then((ok) => {
            if (!ok) return;
            setEdits({});
            // The address changes once the new inbox is confirmed, so the server answers with the old one.
            if (useApp.getState().data.settings.email !== s.email.trim().toLowerCase())
              toast.info(`Check ${s.email} for a link`, { description: "Your email address changes when you open it. Until then, keep signing in with the old one." });
            else toast.success("Settings saved");
          })}
        />
      )}
    </>
  );
}

function PasswordForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-10 grid max-w-2xl gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        if (f.get("next") !== f.get("again")) return setError("The two new passwords do not match.");
        setError("");
        setBusy(true);
        auth
          .changePassword({ current: String(f.get("current")), password: String(f.get("next")) })
          .then(
            () => {
              form.reset();
              toast.success("Password changed");
            },
            (err: Error) => toast.error("Your password was not changed", { description: err.message }),
          )
          .finally(() => setBusy(false));
      }}
    >
      <h2 className="font-serif text-[17px] sm:col-span-2">Password</h2>
      <Field label="Current password" className="sm:col-span-2"><Input name="current" type="password" required autoComplete="current-password" /></Field>
      <Field label="New password"><Input name="next" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <Field label="Repeat new password" error={error}><Input name="again" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <div className="sm:col-span-2"><Button type="submit" variant="secondary" disabled={busy}>Change password</Button></div>
    </form>
  );
}

function TeamPanel() {
  const team = useData("team");
  const plan = useData("plans").find((p) => p.id === useApp.getState().data.settings.plan);
  const { put, remove } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const owner = useData("me").access === "Owner";
  const full = !!plan && team.length >= plan.seats;
  return (
    <>
      {owner && <form
        className="mb-6 grid max-w-2xl items-end gap-3 sm:grid-cols-[1fr_9rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const email = String(f.get("email")).trim().toLowerCase();
          if (team.some((t) => t.email === email)) return toast.error("That person is already on your team.");
          void put("team", { id: uid("tm"), name: "", email, role: f.get("role") as TeamMember["role"], status: "invited" }).then((ok) => ok && toast.success(`Invitation sent to ${email}`));
          e.currentTarget.reset();
        }}
      >
        <Field label="Invite by email"><Input name="email" type="email" required disabled={full} /></Field>
        <Field label="Role"><Select name="role" disabled={full} defaultValue="Editor"><option>Editor</option><option>Viewer</option></Select></Field>
        <Button type="submit" disabled={full}><UserPlus /> Invite</Button>
      </form>}
      <p className="mb-5 text-sm text-muted">
        {team.length} of {plan?.seats} seats used. {plan && team.length > plan.seats ? "Your team is larger than your plan allows, so only the owner can make changes. Remove people or move to a larger plan." : full ? (features.paidPlans ? "Move to a larger plan to invite more people." : "All seats on your plan are in use.") : "Editors can create and send quotations. Viewers can only read them."}
      </p>
      <Table>
        <thead><tr><Th>Person</Th><Th>Role</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
        <tbody>
          {team.map((t) => (
            <tr key={t.id}>
              <Td><span className="font-medium">{t.name || t.email}</span> {t.status === "invited" && <Badge tone="warn">Invited</Badge>}{t.name && <div className="text-[13px] text-muted">{t.email}</div>}</Td>
              <Td className="w-36">
                {t.role === "Owner" || !owner ? t.role : (
                  <Select aria-label={`Role for ${t.name || t.email}`} value={t.role} onChange={(e) => void put("team", { ...t, role: e.target.value as TeamMember["role"] })}><option>Editor</option><option>Viewer</option></Select>
                )}
              </Td>
              <Td className="w-12">
                {t.role !== "Owner" && owner && <Button variant="ghost" size="icon" aria-label={`Remove ${t.name || t.email}`} onClick={() => ask({ title: `Remove ${t.name || t.email}?`, body: "They lose access straight away. Quotations they created stay with your business.", action: "Remove", danger: true, run: () => void remove("team", t.id) })}><Trash2 /></Button>}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {dialog}
    </>
  );
}
