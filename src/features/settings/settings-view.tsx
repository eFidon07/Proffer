"use client";

import { Check, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, Select } from "@/components/ui/field";
import { Badge, PageHeader, Switch, Table, TabPanel, Tabs, Td, Th } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/overlay";
import { auth } from "@/lib/api/auth";
import { features } from "@/lib/features";
import { currencies, formatMoney } from "@/lib/money";
import type { CurrencyCode, Settings, TeamMember } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";
import { SaveBar } from "./save-bar";

const tabs = [
  { value: "profile", label: "Profile" },
  { value: "defaults", label: "Quotation defaults" },
  { value: "notifications", label: "Notifications" },
  { value: "team", label: "Team" },
  { value: "plan", label: "Plan" },
] as const;
type Tab = (typeof tabs)[number]["value"];

export function SettingsView({ initialTab }: { initialTab?: string }) {
  const saved = useData("settings");
  const platform = useData("platform");
  const { setRecord } = useApp.getState();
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
        </TabPanel>

        <TabPanel value="defaults">
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Field label="Currency" className="sm:col-span-2">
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
          </div>
        </TabPanel>

        <TabPanel value="notifications">
          <div className="max-w-2xl divide-y divide-line [&>*]:py-3">
            {([
              ["viewed", "A client opens a quotation", ""],
              ["accepted", "A client accepts or declines", ""],
              ["message", "A client asks a question", ""],
              ["expiring", "A quotation is about to expire", "Two days before the validity date"],
              ["product", "Product news", "At most once a month"],
            ] as const).filter(([k]) => k !== "expiring" || features.reminders).map(([k, label, hint]) => (
              <Switch key={k} label={label} hint={hint || undefined} checked={s.notify[k]} onChange={(v) => set({ notify: { ...s.notify, [k]: v } })} />
            ))}
          </div>
          {features.reminders && <div className="max-w-2xl">
            <h2 className="mt-9 mb-3 font-serif text-[17px]">Client reminders</h2>
            <Switch label="Remind clients who have not replied" hint="A short email with a link back to the quotation" checked={s.reminders.enabled} onChange={(enabled) => set({ reminders: { ...s.reminders, enabled } })} />
            {s.reminders.enabled && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Days after sending"><NumberInput min={1} value={s.reminders.afterDays} onValue={(afterDays) => set({ reminders: { ...s.reminders, afterDays } })} /></Field>
                <Field label="Days before it expires"><NumberInput value={s.reminders.beforeExpiryDays} onValue={(beforeExpiryDays) => set({ reminders: { ...s.reminders, beforeExpiryDays } })} /></Field>
              </div>
            )}
          </div>}
        </TabPanel>

        <TabPanel value="team"><TeamPanel /></TabPanel>
        <TabPanel value="plan"><PlanPanel /></TabPanel>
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
        {team.length} of {plan?.seats} seats used. {full ? (features.paidPlans ? "Move to a larger plan to invite more people." : "All seats on your plan are in use.") : "Editors can create and send quotations. Viewers can only read them."}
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

function PlanPanel() {
  const settings = useData("settings");
  const plans = useData("plans").filter((p) => features.paidPlans || p.id === settings.plan);
  const { setRecord } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const current = plans.find((p) => p.id === settings.plan);
  return (
    <>
      <div className={cn("grid border-y border-line", plans.length > 1 ? "md:grid-cols-3 md:divide-x md:divide-line" : "max-w-md")}>
        {plans.map((p) => {
          const on = p.id === settings.plan;
          return (
            <div key={p.id} className={cn("flex flex-col p-6 max-md:border-b max-md:border-line", on && "bg-brand-50")}>
              <h2 className="flex items-center gap-2 font-serif text-lg">{p.name} {on && <Badge tone="brand">Your plan</Badge>}</h2>
              <p className="mt-1 text-sm text-muted">{p.blurb}</p>
              <p className="tabular mt-4 text-2xl font-semibold">{p.price ? formatMoney(p.price) : "Free"}{p.price > 0 && <span className="text-sm font-normal text-muted"> per month</span>}</p>
              <ul className="mt-4 mb-6 space-y-2 text-sm">
                <Feature>{p.quotesPerMonth ? `${p.quotesPerMonth} quotations a month` : "Unlimited quotations"}</Feature>
                <Feature>{p.seats === 1 ? "One person" : `Up to ${p.seats} people`}</Feature>
                {p.features.map((f) => <Feature key={f}>{f}</Feature>)}
              </ul>
              {features.paidPlans && <Button
                className="mt-auto"
                variant={p.price > (current?.price ?? 0) ? "primary" : "secondary"}
                disabled={on}
                onClick={() => ask({
                  title: `Move to ${p.name}?`,
                  body: p.price > (current?.price ?? 0) ? `You will be charged ${formatMoney(p.price)} per month from today.` : "The change takes effect at the end of the current billing month.",
                  action: `Move to ${p.name}`,
                  // INTEGRATION: open your payment provider's checkout here, then save on success.
                  run: () => void setRecord("settings", { ...settings, plan: p.id }).then((ok) => ok && toast.success(`You are on ${p.name}`)),
                })}
              >
                {on ? "Current plan" : `Choose ${p.name}`}
              </Button>}
            </div>
          );
        })}
      </div>
      {dialog}
    </>
  );
}

const Feature = ({ children }: { children: React.ReactNode }) => <li className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />{children}</li>;
