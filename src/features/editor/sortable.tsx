"use client";

import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Reorderable list. Works with a mouse, touch, or the keyboard (Space to lift, arrows to move). */
export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  children,
}: {
  items: T[];
  onReorder: (items: T[]) => void;
  children: (item: T, index: number) => ReactNode;
}) {
  return (
    <DragDropProvider
      onDragEnd={(event) => {
        if (event.canceled) return;
        const next = move(items, event);
        if (next.some((x, i) => x.id !== items[i].id)) onReorder(next);
      }}
    >
      {items.map(children)}
    </DragDropProvider>
  );
}

export function SortableRow({
  id,
  index,
  label,
  className,
  children,
}: {
  id: string;
  index: number;
  label: string;
  className?: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id, index });
  return (
    <div ref={ref} className={cn(className, isDragging && "relative z-10 bg-white shadow-pop")}>
      {children(
        <button
          ref={handleRef}
          type="button"
          aria-label={`Move ${label}`}
          className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center text-line-strong hover:text-ink active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>,
      )}
    </div>
  );
}
