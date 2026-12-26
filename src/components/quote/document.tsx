"use client";

import { Fragment, type CSSProperties, type ReactNode } from "react";
import { asText, mix, textOn } from "@/lib/color";
import { formatDate } from "@/lib/dates";
import { fonts, papers, SIDE_COLUMN } from "@/lib/design";
import { formatMoney, isCounted, lineTotal, quantity, splitTotal, totals } from "@/lib/money";
import type { Acceptance, Block, Brand, Party, QuoteContent } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

export interface DocumentMeta {
  number: string;
  issueDate: string;
  validUntil: string;
  client: Party;
  acceptance?: Acceptance;
}

export interface DocumentProps {
  content: QuoteContent;
  meta: DocumentMeta;
  brand: Brand;
  /** Editor only: makes sections clickable and outlines the active one. */
  onSelect?: (blockId: string) => void;
  selectedId?: string;
  /** Client view only: lets the client switch optional items on and off. */
  onToggleOption?: (itemId: string) => void;
}

/** Natural width of the sheet in CSS pixels (A4 at 96dpi). */
export const SHEET_WIDTH = 794;
export const SHEET_HEIGHT = 1123;

const pad = { compact: 40, regular: 52, roomy: 64 };
const gap = { compact: 22, regular: 30, roomy: 42 };
const rowPad = { compact: 6, regular: 10, roomy: 14 };

/**
 * Draws a quotation. The editor, thumbnails, client page and print all use this one component,
 * so what the user designs is exactly what the client receives.
 */
export function QuoteDocument(props: DocumentProps) {
  const { content, meta, brand } = props;
  const d = content.design;
  const accentInk = asText(d.accent);
  const vars = {
    "--accent": d.accent,
    "--accent-ink": accentInk,
    "--on-accent": textOn(d.accent),
    "--tint": mix(d.accent, "#ffffff", 0.92),
    "--rule": mix(d.accent, "#ffffff", 0.72),
    "--head": fonts[d.headingFont].stack,
    "--pad": `min(${pad[d.density]}px, ${pad[d.density] / 7.9}cqw)`,
    "--gap": `${gap[d.density]}px`,
    "--row": `${rowPad[d.density]}px`,
    fontFamily: fonts[d.bodyFont].stack,
    background: papers[d.paper].color,
    minHeight: SHEET_HEIGHT,
  } as CSSProperties;

  const Layout = layoutMap[d.layout];
  return (
    <article className="@container flex flex-col text-[13px] leading-[1.6] text-[#1f2927]" style={vars} aria-label={`Quotation ${meta.number}`}>
      {d.cover && <Cover content={content} meta={meta} brand={brand} />}
      <Layout {...props} />
    </article>
  );
}

/* Shared parts */

function Mark({ brand, inverse = false, size = 44 }: { brand: Brand; inverse?: boolean; size?: number }) {
  if (brand.logo)
    // eslint-disable-next-line @next/next/no-img-element -- user upload held as a data URL
    return <img src={brand.logo} alt={`${brand.businessName} logo`} style={{ maxHeight: size * 1.3, maxWidth: 200 }} className="object-contain" />;
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center"
      style={{
        width: size,
        height: size,
        fontFamily: "var(--head)",
        fontSize: size * 0.38,
        fontWeight: 600,
        background: inverse ? "var(--on-accent)" : "var(--accent)",
        color: inverse ? "var(--accent)" : "var(--on-accent)",
      }}
    >
      {initials(brand.businessName) || "B"}
    </span>
  );
}

const H = ({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) => (
  <h3 className={cn("mb-2 text-[15px] leading-snug font-semibold text-(--accent-ink)", className)} style={{ fontFamily: "var(--head)", ...style }}>
    {children}
  </h3>
);

const Label = ({ children }: { children: ReactNode }) => <div className="text-[11.5px] opacity-70">{children}</div>;

function BrandLines({ brand }: { brand: Brand }) {
  return (
    <>
      {[brand.address, brand.phone, brand.email, brand.website, brand.taxId].filter(Boolean).map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </>
  );
}

function ClientLines({ client }: { client: Party }) {
  if (!client.name && !client.company) return <div className="opacity-70">No client chosen yet</div>;
  return (
    <>
      <div className="font-semibold">{client.name || client.company}</div>
      {client.name && client.company && <div>{client.company}</div>}
      {[client.address, client.email, client.phone].filter(Boolean).map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </>
  );
}

const Title = ({ children, size = 27 }: { children: ReactNode; size?: number }) => (
  <h2 className="leading-[1.2] font-semibold text-balance" style={{ fontFamily: "var(--head)", fontSize: `clamp(20px, ${size / 5}cqw, ${size}px)` }}>
    {children}
  </h2>
);

const Footer = ({ brand }: { brand: Brand }) =>
  brand.footerNote ? (
    <footer className="mt-auto pt-(--gap) text-[12px] opacity-75">{brand.footerNote}</footer>
  ) : null;

function Cover({ content, meta, brand }: { content: QuoteContent; meta: DocumentMeta; brand: Brand }) {
  return (
    <section className="print-cover flex flex-col justify-between bg-(--accent) p-[min(64px,8cqw)] text-(--on-accent)" style={{ height: `min(${SHEET_HEIGHT}px, 141cqw)`, breakAfter: "page" }}>
      <div className="flex items-center gap-4">
        <Mark brand={brand} inverse size={56} />
        <div className="text-[17px] font-semibold" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</div>
      </div>
      <div>
        <Title size={52}>{content.title}</Title>
        <p className="mt-6 text-[17px]">Prepared for {meta.client.company || meta.client.name || "your client"}</p>
      </div>
      <div className="flex gap-12 text-[14px] @max-xl:gap-6">
        <div><Label>Quotation</Label>{meta.number}</div>
        <div><Label>Date</Label>{formatDate(meta.issueDate, "long")}</div>
        <div><Label>Valid until</Label>{formatDate(meta.validUntil, "long")}</div>
      </div>
    </section>
  );
}

/* Layouts */

function Letterhead(p: DocumentProps) {
  const { brand, meta, content } = p;
  return (
    <div className="print-flow flex flex-1 flex-col p-(--pad)">
      <header className="flex items-start justify-between gap-8 border-b-2 border-(--accent) pb-6 @max-xl:flex-col @max-xl:gap-4">
        <div className="flex items-center gap-4">
          <Mark brand={brand} size={50} />
          <div>
            <div className="text-[18px] leading-tight font-semibold" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</div>
            <div className="mt-0.5 opacity-75">{brand.tagline}</div>
          </div>
        </div>
        <div className="text-right text-[12px] @max-xl:text-left"><BrandLines brand={brand} /></div>
      </header>
      <div className="mt-(--gap) grid grid-cols-[1fr_auto] gap-10 @max-xl:grid-cols-1 @max-xl:gap-5">
        <div>
          <Title>{content.title}</Title>
          <div className="mt-5"><Label>Prepared for</Label><ClientLines client={meta.client} /></div>
        </div>
        <div className="grid w-48 content-start gap-2.5 @max-xl:w-full @max-xl:grid-cols-3">
          <div><Label>Quotation</Label>{meta.number}</div>
          <div><Label>Date</Label>{formatDate(meta.issueDate)}</div>
          <div><Label>Valid until</Label>{formatDate(meta.validUntil)}</div>
        </div>
      </div>
      <Blocks {...p} />
      <Footer brand={brand} />
    </div>
  );
}

function Band(p: DocumentProps) {
  const { brand, meta, content } = p;
  return (
    <>
      <header className="bg-(--accent) px-(--pad) py-9 text-(--on-accent)">
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <Mark brand={brand} inverse size={40} />
            <div className="text-[16px] font-semibold" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</div>
          </div>
          <div className="text-[14px]">Quotation {meta.number}</div>
        </div>
        <div className="mt-11 max-w-[560px]"><Title size={34}>{content.title}</Title></div>
      </header>
      <div className="grid grid-cols-[1.7fr_0.9fr_1.4fr] gap-6 bg-(--tint) @max-xl:grid-cols-2 @max-xl:gap-4 px-(--pad) py-5 text-[12.5px]">
        <div className="@max-xl:col-span-2"><Label>Prepared for</Label><ClientLines client={meta.client} /></div>
        <div><Label>Date</Label>{formatDate(meta.issueDate)}<div className="h-2" /><Label>Valid until</Label>{formatDate(meta.validUntil)}</div>
        <div className="min-w-0 break-words"><Label>From</Label><BrandLines brand={brand} /></div>
      </div>
      <div className="print-flow flex flex-1 flex-col px-(--pad) pb-(--pad)">
        <Blocks {...p} />
        <Footer brand={brand} />
      </div>
    </>
  );
}

function Split(p: DocumentProps) {
  const { brand, meta, content } = p;
  return (
    <div className="print-fill flex flex-1 @max-xl:flex-col">
      <aside className="flex w-(--side) shrink-0 flex-col gap-7 bg-(--tint) px-7 py-(--pad) text-[12.5px] @max-xl:w-full @max-xl:gap-4 @max-xl:px-(--pad)" style={{ "--side": `${SIDE_COLUMN}px` } as CSSProperties}>
        <Mark brand={brand} size={58} />
        <div className="break-words">
          <div className="mb-1 text-[15px] leading-snug font-semibold text-(--accent-ink)" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</div>
          <BrandLines brand={brand} />
        </div>
        <div className="break-words"><Label>Prepared for</Label><ClientLines client={meta.client} /></div>
        <div><Label>Quotation</Label>{meta.number}</div>
        <div><Label>Date</Label>{formatDate(meta.issueDate)}</div>
        <div><Label>Valid until</Label>{formatDate(meta.validUntil)}</div>
      </aside>
      <div className="print-flow flex min-w-0 flex-1 flex-col px-9 py-(--pad) @max-xl:px-(--pad)">
        <Title size={30}>{content.title}</Title>
        <Blocks {...p} />
        <Footer brand={brand} />
      </div>
    </div>
  );
}

function Ledger(p: DocumentProps) {
  const { brand, meta, content } = p;
  const cell = "border-(--accent) p-3";
  return (
    <div className="print-flow flex flex-1 flex-col p-(--pad)">
      <header className="border-[1.5px] border-(--accent)">
        <div className="grid grid-cols-[1fr_210px] @max-xl:grid-cols-[1fr_120px]">
          <div className={cn(cell, "flex items-center gap-3 border-r")}>
            <Mark brand={brand} size={42} />
            <div>
              <div className="text-[17px] leading-tight font-bold" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</div>
              <div className="opacity-75">{brand.tagline}</div>
            </div>
          </div>
          <div className="flex flex-col justify-center bg-(--accent) p-3 text-(--on-accent)">
            <div className="text-[17px] font-bold" style={{ fontFamily: "var(--head)" }}>Quotation</div>
            <div className="text-[14px]">{meta.number}</div>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_1fr_210px] border-t border-(--accent) @max-xl:grid-cols-1 @max-xl:divide-y @max-xl:divide-(--accent)">
          <div className={cn(cell, "border-r @max-xl:border-r-0")}><Label>To</Label><ClientLines client={meta.client} /></div>
          <div className={cn(cell, "border-r break-words @max-xl:border-r-0")}><Label>From</Label><BrandLines brand={brand} /></div>
          <div className="grid">
            <div className={cell}><Label>Date</Label>{formatDate(meta.issueDate)}</div>
            <div className={cn(cell, "border-t")}><Label>Valid until</Label>{formatDate(meta.validUntil)}</div>
          </div>
        </div>
        <div className={cn(cell, "border-t")}><Label>For</Label><div className="text-[15px] font-semibold">{content.title}</div></div>
      </header>
      <Blocks {...p} />
      <Footer brand={brand} />
    </div>
  );
}

function Statement(p: DocumentProps) {
  const { brand, meta, content } = p;
  return (
    <div className="print-flow flex flex-1 flex-col p-(--pad)">
      <header>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Mark brand={brand} size={36} />
            <span className="text-[15px] font-semibold" style={{ fontFamily: "var(--head)" }}>{brand.businessName}</span>
          </div>
          <span>{meta.number}</span>
        </div>
        <div className="mt-14 max-w-[600px] @max-xl:mt-8 print:mt-6 text-(--accent-ink)"><Title size={46}>{content.title}</Title></div>
        <div className="mt-9 grid grid-cols-[1fr_1fr_auto] gap-8 border-y border-(--rule) py-5 print:mt-6 print:py-4 @max-xl:grid-cols-2 @max-xl:gap-5">
          <div><Label>Prepared for</Label><ClientLines client={meta.client} /></div>
          <div><Label>Date</Label>{formatDate(meta.issueDate)}<div className="h-2" /><Label>Valid until</Label>{formatDate(meta.validUntil)}</div>
          <div className="text-right @max-xl:text-left"><Label>Total</Label><div className="tabular text-[27px] leading-tight font-semibold">{formatMoney(totals(content).total, content.currency)}</div></div>
        </div>
      </header>
      <Blocks {...p} />
      <div className="mt-auto pt-(--gap)">
        <div className="flex flex-wrap gap-x-5 border-t border-(--rule) pt-4 text-[12px] print:pt-2">
        {[brand.address, brand.phone, brand.email, brand.website, brand.taxId].filter(Boolean).map((l, i) => <span key={i}>{l}</span>)}
        {brand.footerNote && <span className="w-full opacity-75">{brand.footerNote}</span>}
        </div>
      </div>
    </div>
  );
}

const layoutMap = { letterhead: Letterhead, band: Band, split: Split, ledger: Ledger, statement: Statement };

/* Sections */

function Blocks(p: DocumentProps) {
  const { onSelect, selectedId } = p;
  return (
    <div className="print-flow flex flex-col gap-(--gap) pt-(--gap)" data-blocks>
      {p.content.blocks
        .filter((b) => !b.hidden)
        .map((b) =>
          onSelect ? (
            // Mouse shortcut only. Keyboard users reach the same sections from the editor panel.
            <div
              key={b.id}
              data-block={b.id}
              onClick={() => onSelect(b.id)}
              className={cn(
                "-m-2 cursor-pointer p-2 outline-1 outline-transparent hover:outline-brand-300",
                selectedId === b.id && "outline-2 outline-brand-500 hover:outline-brand-500",
              )}
            >
              <BlockView block={b} {...p} />
            </div>
          ) : (
            <BlockView key={b.id} block={b} {...p} />
          ),
        )}
    </div>
  );
}

function BlockView({ block: b, ...p }: DocumentProps & { block: Block }) {
  const { content, meta, brand } = p;
  switch (b.type) {
    case "text":
      return (
        <section className="keep-together">
          {b.title && <H>{b.title}</H>}
          <p className="max-w-[68ch] whitespace-pre-line">{b.body}</p>
        </section>
      );
    case "items":
      return <Items {...p} title={b.title} />;
    case "totals":
      return <Totals content={content} title={b.title} />;
    case "timeline":
      return (
        <section className="keep-together">
          {b.title && <H>{b.title}</H>}
          <dl className="grid grid-cols-[minmax(110px,auto)_1fr]">
            {b.rows?.map((r) => (
              <Fragment key={r.id}>
                <dt className="border-t border-(--rule) py-(--row) pr-6 font-semibold">{r.label}</dt>
                <dd className="border-t border-(--rule) py-(--row)">{r.detail}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      );
    case "payment": {
      const amounts = splitTotal(totals(content).total, b.milestones?.map((m) => m.percent) ?? []);
      return (
        <section className="keep-together">
          {b.title && <H>{b.title}</H>}
          <table className="w-full">
            <tbody>
              {b.milestones?.map((m, i) => (
                <tr key={m.id} className="border-t border-(--rule)">
                  <td className="py-(--row)">{m.label}</td>
                  <td className="tabular w-16 py-(--row) text-right">{m.percent}%</td>
                  <td className="tabular w-36 py-(--row) text-right font-semibold">{formatMoney(amounts[i], content.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {brand.bankDetails && <p className="mt-3 bg-(--tint) p-3 text-[12.5px] whitespace-pre-line">{brand.bankDetails}</p>}
        </section>
      );
    }
    case "image":
      return (
        <figure className="keep-together">
          {b.src ? (
            // eslint-disable-next-line @next/next/no-img-element -- user upload held as a data URL
            <img src={b.src} alt={b.title || "Attached image"} className="max-h-[520px] w-full object-cover" />
          ) : (
            <div className="grid h-40 place-items-center bg-(--tint) opacity-80">Add an image to this section</div>
          )}
          {b.title && <figcaption className="mt-2 text-[12px] opacity-75">{b.title}</figcaption>}
        </figure>
      );
    case "signature": {
      const manual = meta.acceptance?.mode === "manual";
      return (
        <section className="keep-together">
          {b.title && <H>{b.title}</H>}
          <p className="max-w-[68ch] whitespace-pre-line">{b.body}</p>
          <div className="mt-6 grid grid-cols-2 gap-10 print:mt-3">
            <SignLine label={manual ? `Marked as accepted by ${meta.acceptance!.name}. Not signed by the client.` : meta.acceptance ? `Signed by ${meta.acceptance.name}` : "Client signature"}>
              {meta.acceptance?.signature ? (
                // eslint-disable-next-line @next/next/no-img-element -- drawn signature held as a data URL
                <img src={meta.acceptance.signature} alt={`Signature of ${meta.acceptance.name}`} className="h-12" />
              ) : meta.acceptance && !manual ? (
                <span className="font-serif text-[22px] italic">{meta.acceptance.name}</span>
              ) : null}
            </SignLine>
            <SignLine label="Date">{meta.acceptance && <span>{formatDate(meta.acceptance.at, "long")}</span>}</SignLine>
          </div>
        </section>
      );
    }
    case "pagebreak":
      return (
        <div className={cn("page-break", p.onSelect && "relative border-t border-dashed border-line-strong text-center")}>
          {p.onSelect && <span className="no-print relative -top-3 bg-white px-2 text-[11.5px] text-muted">New page starts here when printed</span>}
        </div>
      );
  }
}

const SignLine = ({ label, children }: { label: string; children?: ReactNode }) => (
  <div>
    <div className="flex h-14 items-end print:h-12 border-b border-[#1f2927] pb-1.5">{children}</div>
    <div className="mt-1.5 text-[12px] opacity-75">{label}</div>
  </div>
);

function Items({ content, title, onToggleOption }: DocumentProps & { title: string }) {
  const { design: d, currency, items } = content;
  const boxed = d.table === "boxed";
  const cell = cn("py-(--row) align-top", d.table === "plain" ? "px-0 pr-3 last:pr-0" : "px-3", boxed && "border border-(--rule)");
  const head = cn(
    "py-2 text-left text-[12px] font-semibold",
    d.table === "plain" ? "px-0 pr-3 last:pr-0" : "px-3",
    boxed && "border border-(--accent)",
  );
  const headRow =
    boxed || d.table === "striped"
      ? "bg-(--accent) text-(--on-accent)"
      : d.table === "ruled"
        ? "border-y-[1.5px] border-(--accent) text-(--accent-ink)"
        : "text-(--accent-ink)";

  return (
    <section>
      {title && <H>{title}</H>}
      <table className="w-full border-collapse">
        <thead>
          <tr className={headRow}>
            <th className={head}>Item</th>
            {d.showQuantity && <th className={cn(head, "w-[80px] text-right @max-xl:hidden")}>Quantity</th>}
            {d.showQuantity && <th className={cn(head, "w-[96px] text-right @max-xl:hidden")}>Price</th>}
            <th className={cn(head, "w-[108px] text-right")}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i, n) => {
            const counted = isCounted(i);
            return (
              <tr key={i.id} className={cn(d.table === "ruled" && "border-b border-(--rule)", d.table === "striped" && n % 2 === 1 && "bg-(--tint)")}>
                <td className={cell}>
                  <div className="flex gap-2.5">
                    {i.optional && onToggleOption && (
                      <input
                        type="checkbox"
                        checked={i.selected}
                        onChange={() => onToggleOption(i.id)}
                        aria-label={`Include ${i.name}`}
                        className="mt-0.5 size-4 shrink-0 accent-(--accent-ink)"
                      />
                    )}
                    <div className={cn(!counted && "opacity-85")}>
                      <div className="font-semibold">
                        {i.name || "Untitled item"}
                        {i.optional && <span className="ml-2 font-normal text-(--accent-ink)">{i.selected ? "Optional, included" : "Optional"}</span>}
                      </div>
                      {d.showItemNotes && i.description && <div className="text-[12.5px] opacity-85">{i.description}</div>}
                      {d.showQuantity && <div className="tabular hidden text-[12.5px] opacity-85 @max-xl:block">{quantity(i)} at {formatMoney(i.price, currency)}</div>}
                    </div>
                  </div>
                </td>
                {d.showQuantity && <td className={cn(cell, "tabular text-right whitespace-nowrap @max-xl:hidden")}>{quantity(i)}</td>}
                {d.showQuantity && <td className={cn(cell, "tabular text-right whitespace-nowrap @max-xl:hidden")}>{formatMoney(i.price, currency)}</td>}
                <td className={cn(cell, "tabular text-right whitespace-nowrap font-semibold", !counted && "font-normal opacity-85")}>{formatMoney(lineTotal(i), currency)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && <p className="py-4 opacity-70">No items yet.</p>}
    </section>
  );
}

function Totals({ content, title }: { content: QuoteContent; title: string }) {
  const t = totals(content);
  const m = (n: number) => formatMoney(n, content.currency);
  const row = "flex justify-between gap-6 px-3 py-1.5";
  const { discount } = content;
  return (
    <section className="keep-together tabular ml-auto w-[310px] max-w-full">
      {(t.discount > 0 || t.tax > 0) && <div className={row}><span>Subtotal</span><span>{m(t.subtotal)}</span></div>}
      {t.discount > 0 && (
        <div className={row}><span>Discount{discount.type === "percent" && ` (${discount.value}%)`}</span><span>−{m(t.discount)}</span></div>
      )}
      {t.tax > 0 && <div className={row}><span>{content.taxLabel} ({content.taxRate}%)</span><span>{m(t.tax)}</span></div>}
      <div className="mt-1.5 flex items-baseline justify-between gap-4 bg-(--accent) px-3 py-3 text-(--on-accent)">
        <span className="font-semibold" style={{ fontFamily: "var(--head)" }}>{title || "Total"}</span>
        <span className="text-[19px] font-bold">{m(t.total)}</span>
      </div>
    </section>
  );
}
