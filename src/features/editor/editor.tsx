"use client";

import { ArrowLeft, CloudAlert, Cloud, CloudCheck, Redo2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Sheet } from "@/components/quote/sheet";
import { SHEET_WIDTH } from "@/components/quote/document";
import { Button, buttonClass } from "@/components/ui/button";
import { Segmented, Select } from "@/components/ui/field";
import { Tabs } from "@/components/ui/misc";
import type { Brand, CatalogueItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ContentPanel } from "./content-panel";
import { DesignPanel } from "./design-panel";
import { useEditor, type Draft, type Update } from "./use-editor";

const saveLabels = {
  saved: { text: "Saved", icon: CloudCheck },
  saving: { text: "Saving", icon: Cloud },
  failed: { text: "Not saved", icon: CloudAlert },
};

interface EditorProps<T extends Draft> {
  initial: T;
  /** The current Brand kit. */
  brand: Brand;
  /** The brand kept with a quotation when it was sent. It is shown instead of `brand`. */
  sentBrand?: Brand;
  catalogue?: CatalogueItem[];
  backHref: string;
  backLabel: string;
  onSave: (draft: T) => Promise<boolean>;
  details: (draft: T, update: Update<T>) => ReactNode;
  /** `flush` saves pending edits before an action such as sending. It resolves to false if that fails. */
  actions: (flush: () => Promise<boolean>) => ReactNode;
  canUseBrand?: boolean;
}

/**
 * Full-screen editor used for both quotations and admin templates.
 * Next.js keeps pages alive after you leave them, so this starts afresh on each visit. Otherwise an old
 * copy could overwrite changes made elsewhere in the meantime.
 */
export function Editor<T extends Draft>(props: EditorProps<T>) {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((n) => n + 1), []);
  return <EditorSession key={visit} {...props} />;
}

function EditorSession<T extends Draft>({
  initial,
  brand,
  sentBrand,
  catalogue = [],
  backHref,
  backLabel,
  onSave,
  details,
  actions,
  canUseBrand = false,
}: EditorProps<T>) {
  const { draft, update, undo, redo, canUndo, canRedo, saveState, flush } = useEditor(initial, onSave);
  const [tab, setTab] = useState<"content" | "design" | "details">("content");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [selected, setSelected] = useState("");
  const [zoom, setZoom] = useState("fit");
  const canvas = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  const reveal = (root: HTMLElement | null, attr: string, id: string) =>
    requestAnimationFrame(() => root?.querySelector(`[${attr}="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));

  const s = saveLabels[saveState];
  const shownBrand = draft.brand ?? sentBrand ?? brand;

  return (
    <div className="flex h-dvh flex-col">
      <header className="no-print flex h-15 shrink-0 items-center gap-2 border-b border-line bg-white px-3 sm:px-4">
        <Link href={backHref} aria-label={backLabel} className={buttonClass({ variant: "ghost", size: "icon" })}><ArrowLeft /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{draft.title || "Untitled quotation"}</h1>
          <p role="status" className={cn("flex items-center gap-1 text-[13px] text-muted", saveState === "failed" && "text-danger")}>
            <s.icon aria-hidden className="size-3.5" /> {s.text}
            {saveState === "failed" && <button type="button" className="ml-1 underline" onClick={() => void flush()}>Try again</button>}
          </p>
        </div>
        <Select aria-label="Zoom" value={zoom} onChange={(e) => setZoom(e.target.value)} className="mr-1 h-9 w-22 max-lg:hidden">
          <option value="fit">Fit</option>
          <option value="0.75">75%</option>
          <option value="1">100%</option>
          <option value="1.25">125%</option>
        </Select>
        <div className="hidden sm:flex">
          <Button variant="ghost" size="icon" aria-label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></Button>
          <Button variant="ghost" size="icon" aria-label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></Button>
        </div>
        {actions(flush)}
      </header>

      <div className="no-print border-b border-line p-2 lg:hidden">
        <Segmented label="View" value={view} onChange={setView} options={[{ value: "edit", label: "Edit" }, { value: "preview", label: "Preview" }]} />
      </div>

      <div className="flex min-h-0 flex-1">
        <aside aria-label="Editing panel" className={cn("no-print flex w-full flex-col border-r border-line bg-white lg:w-[26rem] lg:shrink-0", view === "preview" && "max-lg:hidden")}>
          <Tabs value={tab} onChange={setTab} className="px-5" tabs={[{ value: "content", label: "Content" }, { value: "design", label: "Design" }, { value: "details", label: "Details" }]} />
          <div ref={panel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {tab === "content" && (
              <ContentPanel
                draft={draft}
                update={update as Update}
                selectedId={selected}
                onSelect={(id) => {
                  setSelected(id);
                  if (id) reveal(canvas.current, "data-block", id);
                }}
                catalogue={catalogue}
              />
            )}
            {tab === "design" && <DesignPanel draft={draft} update={update as Update} brand={brand} shownBrand={shownBrand} canUseBrand={canUseBrand} />}
            {tab === "details" && details(draft, update)}
          </div>
        </aside>

        <main className={cn("relative flex min-w-0 flex-1 flex-col bg-brand-50", view === "edit" && "max-lg:hidden")}>
          {/* Focusable, so that the arrow keys can scroll it. */}
          <div ref={canvas} tabIndex={0} role="region" aria-label="Quotation preview" className="min-h-0 flex-1 overflow-auto p-4 sm:p-8">
            <div className="mx-auto" style={{ width: zoom === "fit" ? "100%" : SHEET_WIDTH * Number(zoom), maxWidth: zoom === "fit" ? 900 : undefined }}>
              <Sheet
                content={draft}
                meta={draft}
                brand={shownBrand}
                selectedId={selected}
                onSelect={(id) => {
                  setTab("content");
                  setView("edit");
                  setSelected(id);
                  reveal(panel.current, "data-panel", id);
                }}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
