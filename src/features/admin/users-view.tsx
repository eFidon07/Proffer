"use client";

import { Download, KeyRound, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, SearchInput, Select, Textarea } from "@/components/ui/field";
import { Avatar, Badge, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { auth } from "@/lib/api/auth";
import { downloadData } from "@/features/settings/data-panel";
import { formatDate, now, timeAgo } from "@/lib/dates";
import type { AdminUser, PlanId } from "@/lib/types";
import { downloadCsv, plural, uid } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";

export const planNames: Record<PlanId, string> = { free: "Free", pro: "Pro", business: "Business" };
const state = {
  active: { label: "Active", tone: "good" },
  suspended: { label: "Suspended", tone: "bad" },
  invited: { label: "Invited", tone: "warn" },
} as const;

export function UsersView() {
  const users = useData("users");
  const { put, remove } = useApp.getState();
  const { ask, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState("");
  const [inviting, setInviting] = useState(false);
  const q = query.trim().toLowerCase();
  const rows = users.filter((u) => (!plan || u.plan === plan) && (!status || u.status === status) && (!q || `${u.name} ${u.email} ${u.business}`.toLowerCase().includes(q)));
  const u = users.find((x) => x.id === openId);

  const change = async (user: AdminUser, patch: Partial<AdminUser>, action: string) => {
    if (!(await put("users", { ...user, ...patch }))) return;
    toast.success(`${action}: ${user.business}`);
  };

  return (
    <>
      <PageHeader
        title="Users"
        actions={
          <>
            <Button variant="secondary" disabled={!rows.length} onClick={() => downloadCsv("users.csv", [["Name", "Email", "Business", "Country", "Plan", "Status", "Quotations", "Joined"], ...rows.map((r) => [r.name, r.email, r.business, r.country, planNames[r.plan], state[r.status].label, r.quotes, r.joinedAt.slice(0, 10)])])}><Download /> Export CSV</Button>
            <Button onClick={() => setInviting(true)}><UserPlus /> Invite user</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput label="Search name, email or business" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-60 flex-1 sm:max-w-sm" />
        <Select aria-label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)} className="w-36"><option value="">All plans</option>{Object.entries(planNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40"><option value="">Any status</option>{Object.entries(state).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
      </div>
      {rows.length ? (
        <Table>
          <thead><tr><Th>User</Th><Th className="hidden lg:table-cell">Country</Th><Th>Plan</Th><Th>Status</Th><Th className="hidden pr-8 text-right md:table-cell">Quotations</Th><Th className="hidden md:table-cell">Last seen</Th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-panel">
                <Td><button type="button" onClick={() => setOpenId(r.id)} className="flex items-center gap-3 text-left"><Avatar name={r.name} /><span><span className="block font-medium hover:underline">{r.name}</span><span className="block text-[13px] text-muted">{r.business}</span></span></button></Td>
                <Td className="hidden lg:table-cell">{r.country}</Td>
                <Td>{planNames[r.plan]}</Td>
                <Td><Badge tone={state[r.status].tone}>{state[r.status].label}</Badge></Td>
                <Td className="tabular hidden pr-8 text-right md:table-cell">{r.quotes}</Td>
                <Td className="hidden md:table-cell">{timeAgo(r.lastSeenAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title="No users match" body="Clear a filter or try another search." action={<Button variant="secondary" onClick={() => { setQuery(""); setPlan(""); setStatus(""); }}>Clear filters</Button>} />}

      <Modal
        side open={!!u} onOpenChange={(o) => !o && setOpenId("")} title={u?.name ?? ""} description={u?.business}
        footer={u && (u.status === "suspended" ? (
          <Button onClick={() => void change(u, { status: "active" }, "Restored account")}>Restore account</Button>
        ) : (
          <Button variant="danger" onClick={() => ask({ title: `Suspend ${u.business}?`, body: "They cannot sign in, and their client links stop working until you restore the account.", action: "Suspend account", danger: true, run: () => void change(u, { status: "suspended" }, "Suspended account") })}>Suspend account</Button>
        ))}
      >
        {u && (
          <div className="space-y-6 text-sm">
            <dl className="space-y-3">
              {[["Email", u.email], ["Country", u.country], ["Joined", formatDate(u.joinedAt)], ["Last seen", timeAgo(u.lastSeenAt)], ["Quotations", String(u.quotes)]].map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-3"><dt className="text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}
              <div className="grid grid-cols-[7rem_1fr] gap-3"><dt className="text-muted">Status</dt><dd><Badge tone={state[u.status].tone}>{state[u.status].label}</Badge></dd></div>
            </dl>
            <Field label="Plan" hint="Changes apply straight away, with no charge.">
              <Select value={u.plan} onChange={(e) => void change(u, { plan: e.target.value as PlanId }, `Changed plan to ${planNames[e.target.value as PlanId]}`)}>{Object.entries(planNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </Field>
            <form
              key={u.id}
              onSubmit={(e) => { e.preventDefault(); void change(u, { note: String(new FormData(e.currentTarget).get("note")) }, "Updated note"); }}
              className="space-y-2"
            >
              <Field label="Staff note" hint="Only admins can see this."><Textarea name="note" rows={3} defaultValue={u.note} /></Field>
              <Button type="submit" variant="secondary" size="sm">Save note</Button>
            </form>
            <Button variant="secondary" size="sm" onClick={() => auth.requestPasswordReset(u.email).then(
              () => { toast.success(`Reset link sent to ${u.email}`); },
              (e: Error) => toast.error("The reset link was not sent", { description: e.message }),
            )}><KeyRound /> Send password reset</Button>
            {u.status !== "invited" && (
              <section className="space-y-3 border-t border-line pt-5">
                <h3 className="font-medium">Privacy requests</h3>
                <p className="text-muted">Check that the request came from {u.email} before you act on it.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void downloadData(`${u.email}-data.json`, u.id)}><Download /> Download their data</Button>
                  <Button variant="danger" size="sm" onClick={() => ask({ title: `Delete ${u.name}'s account?`, body: "This cannot be undone. If they own a business, its quotations, clients and templates go too. Payment records stay, without their name.", action: "Delete account", danger: true, run: () => void remove("users", u.id).then((ok) => { if (ok) { setOpenId(""); toast.success("Account deleted"); } }) })}><Trash2 /> Delete account</Button>
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>

      <Modal open={inviting} onOpenChange={setInviting} title="Invite user" description="They get an email with a link to set a password.">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "").trim();
            const user: AdminUser = { id: uid("u"), name: v("name"), email: v("email"), business: v("business"), country: v("country"), plan: v("plan") as PlanId, status: "invited", quotes: 0, joinedAt: now(), lastSeenAt: now(), note: "" };
            void put("users", user).then((ok) => { if (ok) { toast.success(`Invitation sent to ${user.email}`); } });
            setInviting(false);
          }}
        >
          <Field label="Name"><Input name="name" required /></Field>
          <Field label="Business"><Input name="business" required /></Field>
          <Field label="Email" className="sm:col-span-2"><Input name="email" type="email" required /></Field>
          <Field label="Country"><Input name="country" defaultValue="Nigeria" /></Field>
          <Field label="Plan"><Select name="plan">{Object.entries(planNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <div className="flex justify-end sm:col-span-2"><Button type="submit">Send invitation</Button></div>
        </form>
      </Modal>
      <p className="mt-4 text-[13px] text-muted">Showing {plural(rows.length, "user")}</p>
      {dialog}
    </>
  );
}
