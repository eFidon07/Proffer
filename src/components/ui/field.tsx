"use client";

import { Search } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const controlClass =
  "h-10 w-full rounded-md border border-line-strong/60 bg-white px-3 text-sm text-ink placeholder:text-muted/80 hover:border-line-strong focus:border-brand-500 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500/30 disabled:bg-panel disabled:text-muted max-sm:text-base";

/** Label, control and hint. The label wraps the control, so no ids are needed. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1.5 block text-[13px] text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[13px] text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export const Input = ({ className, ...p }: ComponentProps<"input">) => (
  <input className={cn(controlClass, className)} {...p} />
);

export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => (
  <textarea className={cn(controlClass, "field-sizing-content h-auto min-h-20 py-2 leading-relaxed", className)} {...p} />
);

export const Select = ({ className, ...p }: ComponentProps<"select">) => (
  <select className={cn(controlClass, "pr-8", className)} {...p} />
);

/** Lets people clear and retype a number without it jumping back to zero. */
export function NumberInput({
  value,
  onValue,
  min = 0,
  max,
  className,
  ...p
}: Omit<ComponentProps<"input">, "value" | "onChange" | "min" | "max"> & {
  value: number;
  onValue: (n: number) => void;
  min?: number;
  max?: number;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      {...p}
      inputMode="decimal"
      className={cn(controlClass, "tabular", className)}
      value={text ?? String(value)}
      onFocus={(e) => {
        setText(String(value));
        e.currentTarget.select();
      }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.]/g, "");
        setText(raw);
        const n = Number(raw);
        if (!Number.isNaN(n)) onValue(Math.min(max ?? Infinity, Math.max(min, n)));
      }}
    />
  );
}

export function SearchInput({ label, className, ...p }: ComponentProps<"input"> & { label: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <Input type="search" aria-label={label} placeholder={label} className="pl-9" {...p} />
    </div>
  );
}

/** Small set of mutually exclusive choices. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{label}</legend>
      <div className="flex rounded-md border border-line-strong/60 bg-white p-0.5">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex h-8.5 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-3 text-[13px] font-medium whitespace-nowrap text-muted hover:text-ink has-checked:bg-brand-100 has-checked:text-brand-800 has-focus-visible:outline-2 has-focus-visible:outline-brand-500"
          >
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
