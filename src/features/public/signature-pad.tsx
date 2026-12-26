"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Draw-to-sign box for mouse, finger or pen. Reports a PNG data URL, or "" when empty. */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height] as const;
  };

  return (
    <div>
      <canvas
        ref={ref}
        width={880}
        height={280}
        aria-label="Draw your signature here. You can type your name instead."
        className="h-35 w-full cursor-crosshair touch-none rounded-md border border-line-strong/60 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const c = e.currentTarget.getContext("2d")!;
          c.lineWidth = 4;
          c.lineCap = c.lineJoin = "round";
          c.strokeStyle = "#14221f";
          c.beginPath();
          c.moveTo(...point(e));
          drawing.current = true;
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const c = e.currentTarget.getContext("2d")!;
          c.lineTo(...point(e));
          c.stroke();
          if (empty) setEmpty(false);
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          if (!empty) onChange(e.currentTarget.toDataURL("image/png"));
        }}
      />
      <div className="mt-1.5 flex items-center justify-between text-[13px] text-muted">
        Draw with your finger or mouse
        <Button
          variant="ghost" size="sm" disabled={empty}
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setEmpty(true);
            onChange("");
          }}
        >Clear</Button>
      </div>
    </div>
  );
}
