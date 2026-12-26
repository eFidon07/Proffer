"use client";

import { Lock, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/quote/sheet";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchInput, Select } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader, Switch, Tabs } from "@/components/ui/misc";
import { Modal, useConfirm } from "@/components/ui/overlay";
import { layouts, withBrand } from "@/lib/design";
import { features } from "@/lib/features";
import { useApp, useCan, useData } from "@/stores/app-store";
import { sampleMeta } from "./sample";

export function TemplatesView() {
  const brand = useData("brand");
  const plan = useData("settings").plan;
  // Without paid plans there is no way to unlock Pro templates, so do not show them to people on Free.
  const all = useData("templates").filter((t) => t.published && (t.tier === "free" || plan !== "free" || features.paidPlans));
  const remove = useApp((s) => s.remove);
  const { ask, dialog } = useConfirm();
  const can = useCan();
  const [tab, setTab] = useState<"library" | "mine">("library");
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("");
  const [branded, setBranded] = useState(true);
  const [openId, setOpenId] = useState("");

  const library = all.filter((t) => !t.own);
  const mine = all.filter((t) => t.own);
  const industries = [...new Set(library.map((t) => t.industry))].sort();
  const q = query.trim().toLowerCase();
  const rows = (tab === "mine" ? mine : library)
    .filter((t) => tab === "mine" || !industry || t.industry === industry)
    .filter((t) => !q || `${t.name} ${t.industry} ${t.description}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.uses - a.uses);
  const current = all.find((t) => t.id === openId);
  const view = (t: (typeof all)[number]) => ({
    content: { ...t, design: branded ? withBrand(t.design, brand) : t.design },
    meta: sampleMeta(t),
    brand: branded ? brand : t.sampleBrand,
  });

  return (
    <>
      <PageHeader title="Templates" description="Finished quotations for real kinds of work. Open one to see it in full, then make it yours." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "library", label: "Library", count: library.length }, { value: "mine", label: "Saved by you", count: mine.length }]} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-5">
        <SearchInput label="Search templates" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-56 flex-1 sm:max-w-xs" />
        {tab === "library" && (
          <Select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className="w-56">
            <option value="">All industries</option>
            {industries.map((i) => <option key={i}>{i}</option>)}
          </Select>
        )}
        <div className="sm:ml-auto"><Switch label="Show in my brand" checked={branded} onChange={setBranded} /></div>
      </div>

      {rows.length ? (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {rows.map((t) => (
            <li key={t.id} className="relative">
              <button type="button" onClick={() => setOpenId(t.id)} className="group block w-full text-left">
                <span className="block border border-line bg-white transition-shadow group-hover:shadow-sheet"><Sheet thumbnail {...view(t)} /></span>
                <span className="mt-3 flex items-start justify-between gap-2">
                  <span className="text-[15px] font-medium group-hover:underline">{t.name}</span>
                  {t.tier === "pro" && <Badge tone="warn">Pro</Badge>}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">{t.description}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : tab === "mine" && !q ? (
        <EmptyState title={can.edit ? "Save your best quotation as a template" : "No saved templates yet"} body={can.edit ? "Open any quotation, choose More actions, then Save as template. It will appear here." : "Templates your team saves appear here."} action={<ButtonLink href="/quotes">Go to quotations</ButtonLink>} />
      ) : (
        <EmptyState title="No template matches that" body={can.edit ? "Try a different word, or start from a blank quotation." : "Try a different word."} action={can.edit && <ButtonLink href="/quotes/new?template=tpl_blank">Start blank</ButtonLink>} />
      )}

      <Modal
        wide
        open={!!current}
        onOpenChange={(o) => !o && setOpenId("")}
        title={current?.name ?? ""}
        description={current && `${layouts[current.design.layout].label} layout. ${current.description}`}
        footer={
          current && can.edit && (
            <>
              {current.own && (
                <Button variant="danger-quiet" className="mr-auto" onClick={() => ask({
                  title: `Delete “${current.name}”?`, body: "Quotations you made from it are not affected.", action: "Delete template", danger: true,
                  run: () => { setOpenId(""); void remove("templates", current.id).then((ok) => ok && toast.success("Template deleted")); },
                })}><Trash2 /> Delete</Button>
              )}
              {current.tier === "pro" && plan === "free" ? can.manage && (
                <ButtonLink href="/settings?tab=plan" onClick={() => setOpenId("")}><Lock /> Upgrade to use</ButtonLink>
              ) : (
                <ButtonLink href={`/quotes/new?template=${current.id}`} onClick={() => setOpenId("")}>Use this template</ButtonLink>
              )}
            </>
          )
        }
      >
        {current && <div className="-mx-6 -my-5 bg-brand-50 p-4 sm:p-8"><Sheet {...view(current)} /></div>}
      </Modal>
      {dialog}
    </>
  );
}
