"use client";

import { Pipette } from "lucide-react";
import { useState } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import { isHex } from "@/lib/color";
import { fonts, swatches } from "@/lib/design";
import type { FontId } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {swatches.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Use colour ${c}`}
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            style={{ background: c }}
            className={cn("size-8 rounded-sm ring-offset-2", value === c && "ring-2 ring-ink")}
          />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <label className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-md border border-line-strong/60 has-focus-visible:outline-2 has-focus-visible:outline-brand-500">
          <Pipette className="size-4 text-muted" aria-hidden />
          <span className="sr-only">Pick any colour</span>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        <Input
          aria-label={`${label} hex code`}
          value={text ?? value}
          onFocus={() => setText(value)}
          onBlur={() => setText(null)}
          onChange={(e) => {
            const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            setText(v);
            if (isHex(v)) onChange(v.toLowerCase());
          }}
          className="max-w-32"
        />
      </div>
    </fieldset>
  );
}

export function FontField({ label, value, onChange }: { label: string; value: FontId; onChange: (f: FontId) => void }) {
  return (
    <Field label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value as FontId)} style={{ fontFamily: fonts[value].stack }}>
        {(Object.keys(fonts) as FontId[]).map((f) => (
          <option key={f} value={f} style={{ fontFamily: fonts[f].stack }}>{fonts[f].label}</option>
        ))}
      </Select>
    </Field>
  );
}
