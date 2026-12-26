"use client";

import { Copy, MoreHorizontal, Pencil, Plus, Star, StarOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/quote/sheet";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader, Table, Tabs, Td, Th } from "@/components/ui/misc";
import { Menu, MenuItem, MenuSeparator, useConfirm } from "@/components/ui/overlay";
import { sampleMeta } from "@/features/templates/sample";
import { now, timeAgo } from "@/lib/dates";
import { layouts } from "@/lib/design";
import { copyContent } from "@/lib/quotes";
import type { Template } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp, useData } from "@/stores/app-store";
import { audit } from "./audit";

export function AdminTemplatesView() {
  const templates = useData("templates").filter((t) => !t.own);
  const { put, remove } = useApp.getState();
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const [tab, setTab] = useState<"all" | "live" | "hidden">("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const rows = templates.filter((t) => (tab === "all" || t.published === (tab === "live")) && (!q || `${t.name} ${t.industry}`.toLowerCase().includes(q)));

  const change = async (t: Template, patch: Partial<Template>, action: string) => {
    if (!(await put("templates", { ...t, ...patch }))) return;
    audit("Templates", action, t.name);
    toast.success(`${action}: ${t.name}`);
  };
  const copy = (from: Template, name: string) => {
    const t: Template = { ...from, ...copyContent(from), id: uid("tpl"), name, published: false, featured: false, uses: 0, updatedAt: now() };
    void put("templates", t);
    audit("Templates", "Created template", name);
    router.push(`/admin/templates/${t.id}/edit`);
  };
  const blank = templates.find((t) => t.id === "tpl_blank") ?? templates[0];

  return (
    <>
      <PageHeader title="Templates" description="What users see in the library. New templates stay hidden until you publish them." actions={<Button disabled={!blank} onClick={() => copy(blank, "New template")}><Plus /> New template</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "all", label: "All", count: templates.length },
        { value: "live", label: "Published", count: templates.filter((t) => t.published).length },
        { value: "hidden", label: "Hidden", count: templates.filter((t) => !t.published).length },
      ]} />
      <SearchInput label="Search templates" value={query} onChange={(e) => setQuery(e.target.value)} className="my-4 max-w-sm" />
      {rows.length ? (
        <Table>
          <thead><tr><Th>Template</Th><Th className="hidden md:table-cell">Industry</Th><Th className="hidden lg:table-cell">Plan</Th><Th>Status</Th><Th className="hidden pr-8 text-right sm:table-cell">Used</Th><Th className="hidden lg:table-cell">Updated</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="hover:bg-panel">
                <Td>
                  <Link href={`/admin/templates/${t.id}/edit`} className="flex items-center gap-4">
                    <span className="block w-12 shrink-0 border border-line"><Sheet thumbnail content={t} meta={sampleMeta(t)} brand={t.sampleBrand} /></span>
                    <span><span className="font-medium hover:underline">{t.name}</span><span className="block text-[13px] text-muted">{layouts[t.design.layout].label}</span></span>
                  </Link>
                </Td>
                <Td className="hidden md:table-cell">{t.industry}</Td>
                <Td className="hidden lg:table-cell">{t.tier === "pro" ? "Pro" : "Free"}</Td>
                <Td><span className="flex flex-wrap gap-1.5"><Badge tone={t.published ? "good" : "neutral"}>{t.published ? "Published" : "Hidden"}</Badge>{t.featured && <Badge tone="warn">Featured</Badge>}</span></Td>
                <Td className="tabular hidden pr-8 text-right sm:table-cell">{t.uses.toLocaleString("en")}</Td>
                <Td className="hidden whitespace-nowrap lg:table-cell">{timeAgo(t.updatedAt)}</Td>
                <Td className="w-44 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" className="max-sm:hidden" onClick={() => void change(t, { published: !t.published, featured: t.featured && !t.published }, t.published ? "Hid template" : "Published template")}>{t.published ? "Hide" : "Publish"}</Button>
                  <Menu trigger={<Button variant="ghost" size="icon" aria-label={`Actions for ${t.name}`}><MoreHorizontal /></Button>}>
                    <MenuItem href={`/admin/templates/${t.id}/edit`}><Pencil /> Edit</MenuItem>
                    <MenuItem disabled={!t.published} onClick={() => void change(t, { featured: !t.featured }, t.featured ? "Removed from featured" : "Featured template")}>{t.featured ? <><StarOff /> Stop featuring</> : <><Star /> Feature</>}</MenuItem>
                    <MenuItem onClick={() => copy(t, `${t.name} (copy)`)}><Copy /> Duplicate</MenuItem>
                    <MenuSeparator />
                    <MenuItem danger onClick={() => ask({ title: `Delete “${t.name}”?`, body: `It has been used ${t.uses.toLocaleString("en")} times. Quotations made from it are not affected.`, action: "Delete template", danger: true, run: () => void remove("templates", t.id).then((ok) => { if (ok) { audit("Templates", "Deleted template", t.name); toast.success("Template deleted"); } }) })}><Trash2 /> Delete</MenuItem>
                  </Menu>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title="No templates here" body="Try another tab or search." />}
      {dialog}
    </>
  );
}
