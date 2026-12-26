"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { QuoteDocument, SHEET_HEIGHT, SHEET_WIDTH, type DocumentProps } from "./document";

/**
 * Fits a full-size quotation into any width.
 * `fluid` stops shrinking on phones and lets the layout reflow at a readable size instead.
 * `thumbnail` crops to the first page and hides it from assistive tech.
 */
export function Sheet({
  thumbnail = false,
  fluid = false,
  className,
  ...doc
}: DocumentProps & { thumbnail?: boolean; fluid?: boolean; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: SHEET_HEIGHT });

  useEffect(() => {
    const o = outer.current!;
    const i = inner.current!;
    const measure = () => setSize({ width: o.clientWidth, height: i.offsetHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  const reflow = fluid && size.width > 0 && size.width < 640;
  const scale = reflow ? 1 : size.width / SHEET_WIDTH;
  const naturalWidth = reflow ? size.width : SHEET_WIDTH;
  return (
    <div ref={outer} className={cn("w-full", thumbnail && "aspect-[794/1123] overflow-hidden", className)} aria-hidden={thumbnail || undefined} inert={thumbnail}>
      <div className="print-sheet" style={{ height: thumbnail ? undefined : size.height * scale, width: thumbnail ? undefined : naturalWidth * scale }}>
        <div
          ref={inner}
          className={cn("print-sheet origin-top-left", !thumbnail && "shadow-sheet")}
          style={{ width: naturalWidth, transform: `scale(${scale})`, visibility: size.width ? "visible" : "hidden" }}
        >
          <QuoteDocument {...doc} />
        </div>
      </div>
    </div>
  );
}
