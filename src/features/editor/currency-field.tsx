"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, NumberInput, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { convertPrices, currencies, formatMoney, hasPrices, ratePair } from "@/lib/money";
import type { CurrencyCode } from "@/lib/types";
import type { Draft, Update } from "./use-editor";

/** Changing the currency must never turn ₦180,000 into $180,000 without anyone noticing, so this asks first. */
export function CurrencyField({ label = "Currency", draft, update, options }: { label?: string; draft: Draft; update: Update; options: CurrencyCode[] }) {
  const [target, setTarget] = useState<CurrencyCode>(draft.currency);
  const [open, setOpen] = useState(false);
  const [rate, setRate] = useState(0);
  const { one, many } = ratePair(draft.currency, target);
  const sample = draft.items.find((i) => i.price !== 0);
  const converted = rate > 0 ? convertPrices(draft, target, rate) : null;
  const example = converted?.items.find((i) => i.id === sample?.id);

  return (
    <>
      <Field label={label}>
        <Select
          value={draft.currency}
          onChange={(e) => {
            const currency = e.target.value as CurrencyCode;
            if (!hasPrices(draft)) return update({ currency });
            setTarget(currency);
            setRate(0);
            setOpen(true);
          }}
        >
          {[...new Set([draft.currency, ...options])].map((c) => <option key={c} value={c}>{currencies[c]}</option>)}
        </Select>
      </Field>
      <Modal open={open} onOpenChange={setOpen} title={`Change to ${currencies[target]}?`} description={`Your prices are in ${currencies[draft.currency]}. Convert them, or keep the same numbers.`}>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!converted) return;
            update(converted);
            setOpen(false);
          }}
        >
          <Field
            label={`How many ${many} is 1 ${one}?`}
            hint={sample && example ? `${formatMoney(sample.price, draft.currency)} becomes ${formatMoney(example.price, target)}` : "Use the rate you want to charge at."}
          >
            <NumberInput value={rate} onValue={setRate} />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => { update({ currency: target }); setOpen(false); }}>Keep the same numbers</Button>
            <Button type="submit" disabled={!converted}>Convert prices</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
