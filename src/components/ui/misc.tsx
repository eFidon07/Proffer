"use client";

import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { AlertTriangle, Check, CircleDashed, Clock, Eye, ImagePlus, Send, X } from "lucide-react";
import { useRef, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import type { QuoteStatus } from "@/lib/types";
import { cn, initials, readImage } from "@/lib/utils";
import { site } from "@/lib/site";
import { Button } from "./button";

/** Three offset copies: the white, canary and rose sheets of a carbonless form. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect x="11" y="9" width="17" height="21" rx="1.5" fill="#f4c2c9" />
      <rect x="7.5" y="5.5" width="17" height="21" rx="1.5" fill="#f2d04b" />
      <rect x="4" y="2" width="17" height="21" rx="1.5" fill="#0e5f56" />
      <path d="M8 8h9M8 12h9M8 16h5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className={cn("font-serif text-lg", light ? "text-white" : "text-ink")}>{site.name}</span>
    </span>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-muted">{hint}</span>}
      </span>
      <BaseSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        className="relative mt-0.5 flex h-6 w-10 shrink-0 cursor-pointer rounded-full bg-line-strong p-0.5 transition-colors data-checked:bg-brand-600"
      >
        <BaseSwitch.Thumb className="size-5 rounded-full bg-white transition-transform data-checked:translate-x-4" />
      </BaseSwitch.Root>
    </label>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  children,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number }[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <BaseTabs.Root value={value} onValueChange={(v) => onChange(v as T)} className={className}>
      <BaseTabs.List className="relative flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => (
          <BaseTabs.Tab
            key={t.value}
            value={t.value}
            className="flex h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink focus-visible:-outline-offset-2 data-active:text-ink"
          >
            {t.label}
            {t.count !== undefined && <span className="tabular text-[13px] font-normal text-muted">{t.count.toLocaleString("en")}</span>}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="absolute bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) bg-brand-600 transition-[translate,width] duration-150" />
      </BaseTabs.List>
      {children}
    </BaseTabs.Root>
  );
}
export const TabPanel = ({ className, ...p }: ComponentProps<typeof BaseTabs.Panel>) => (
  <BaseTabs.Panel className={cn("pt-6 outline-none", className as string)} {...p} />
);

const statusStyles: Record<QuoteStatus, { label: string; cls: string; icon: typeof Check }> = {
  draft: { label: "Draft", cls: "bg-panel text-muted", icon: CircleDashed },
  sent: { label: "Sent", cls: "bg-info-soft text-info", icon: Send },
  viewed: { label: "Opened", cls: "bg-canary-100 text-canary-700", icon: Eye },
  accepted: { label: "Accepted", cls: "bg-good-soft text-good", icon: Check },
  declined: { label: "Declined", cls: "bg-rose-100 text-rose-700", icon: X },
  expired: { label: "Expired", cls: "bg-line text-ink", icon: Clock },
};
export const statusLabel = (s: QuoteStatus) => statusStyles[s].label;

export function StatusBadge({ status }: { status: QuoteStatus }) {
  const s = statusStyles[status];
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-sm px-2 text-[13px] font-medium whitespace-nowrap", s.cls)}>
      <s.icon aria-hidden className="size-3.5" />
      {s.label}
    </span>
  );
}

const tones = {
  neutral: "bg-panel text-muted",
  good: "bg-good-soft text-good",
  warn: "bg-canary-100 text-canary-700",
  bad: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  brand: "bg-brand-100 text-brand-800",
};
export const Badge = ({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) => (
  <span className={cn("inline-flex h-6 items-center rounded-sm px-2 text-[13px] font-medium whitespace-nowrap", tones[tone])}>{children}</span>
);

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-800", className)}>
      {initials(name) || "?"}
    </span>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-2xl leading-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <LogoMark className="size-12 opacity-80" />
      <h2 className="mt-5 font-serif text-lg">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Shown on pages that only make sense for people who can make changes. */
export const ReadOnlyState = ({ action }: { action: ReactNode }) => (
  <EmptyState title="You can read this, but not change it" body="The owner of your business decides who can create and edit quotations." action={action} />
);

/** Says why the form below it cannot be changed. */
export const OwnerOnlyNote = () => <p className="mb-6 max-w-2xl rounded-md bg-panel px-4 py-3 text-sm">Only the owner of your business can change this.</p>;

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <h1 className="mt-4 font-serif text-xl">This page could not load</h1>
      <p className="mt-2 text-sm text-muted">{message} Check your connection, then try again.</p>
      <Button className="mt-5" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      <div className="h-8 w-56 rounded-sm bg-line" />
      <div className="mt-3 h-4 w-80 max-w-full rounded-sm bg-panel" />
      <div className="mt-8 h-28 rounded-md bg-panel" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-12 rounded-sm bg-panel" />
        ))}
      </div>
    </div>
  );
}

/** Figures in one ruled row, like a summary line in a ledger. */
export function StatRow({ stats }: { stats: { label: string; value: string; note?: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-[repeat(var(--n),1fr)]" style={{ "--n": stats.length } as React.CSSProperties}>
      {stats.map((s) => (
        <div key={s.label} className="min-w-0 border-line py-5 pr-4 max-lg:even:border-l max-lg:even:pl-4 max-lg:nth-[n+3]:border-t lg:not-first:border-l lg:not-first:pl-6">
          <dt className="text-sm text-muted">{s.label}</dt>
          <dd className="tabular mt-1 truncate text-2xl font-semibold tracking-tight">{s.value}</dd>
          {s.note && <dd className="mt-1 text-[13px] text-muted">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Section({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-[17px]">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ImagePicker({ label, onImage, maxSize, children }: { label: string; onImage: (dataUrl: string) => void; maxSize?: number; children?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onImage(await readImage(file, maxSize));
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      />
      <Button variant="secondary" size="sm" onClick={() => ref.current?.click()}>
        <ImagePlus /> {children ?? label}
      </Button>
    </>
  );
}

/* Table parts */
export const Table = ({ className, ...p }: ComponentProps<"table">) => (
  <div className="relative overflow-x-auto">
    <table className={cn("w-full border-collapse text-sm", className)} {...p} />
  </div>
);
export const Th = ({ className, ...p }: ComponentProps<"th">) => (
  <th scope="col" className={cn("border-b border-line-strong/50 py-2.5 pr-4 text-left text-[13px] font-medium whitespace-nowrap text-muted last:pr-0", className)} {...p} />
);
export const Td = ({ className, ...p }: ComponentProps<"td">) => (
  <td className={cn("border-b border-line py-3 pr-4 align-middle last:pr-0", className)} {...p} />
);
