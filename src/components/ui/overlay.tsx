"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button, buttonClass } from "./button";

const backdrop =
  "no-print fixed inset-0 z-40 bg-brand-900/45 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute supports-[-webkit-touch-callout:none]:min-h-dvh";

/** A dialog in the centre, or a panel from the right with `side`. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  side = false,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: boolean;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup
          className={cn(
            "no-print fixed z-50 flex flex-col bg-white shadow-pop outline-none",
            side
              ? "inset-y-0 right-0 w-full max-w-md transition-transform duration-250 ease-out data-ending-style:translate-x-full data-starting-style:translate-x-full"
              : "top-1/2 left-1/2 max-h-[min(88dvh,60rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg transition-[opacity,scale] duration-150 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0",
            !side && (wide ? "max-w-4xl" : "max-w-lg"),
          )}
        >
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <Dialog.Title className="font-serif text-lg leading-snug">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className={buttonClass({ variant: "ghost", size: "icon" }, "-mt-1 -mr-2")}>
              <X />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface ConfirmRequest {
  title: string;
  body: string;
  action: string;
  danger?: boolean;
  run: () => void;
}

/** `const { ask, dialog } = useConfirm()`. Render `dialog` once and call `ask({...})`. */
export function useConfirm() {
  const [req, setReq] = useState<ConfirmRequest | null>(null);
  const [open, setOpen] = useState(false);
  const dialog = (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={backdrop} />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-pop transition-opacity duration-150 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0">
          <AlertDialog.Title className="font-serif text-lg">{req?.title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-muted">{req?.body}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Close className={buttonClass({ variant: "secondary" })}>Cancel</AlertDialog.Close>
            <Button
              variant={req?.danger ? "danger" : "primary"}
              onClick={() => {
                setOpen(false);
                req?.run();
              }}
            >
              {req?.action}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
  return {
    dialog,
    ask: (r: ConfirmRequest) => {
      setReq(r);
      setOpen(true);
    },
  };
}

const popup =
  "z-50 origin-(--transform-origin) rounded-md border border-line bg-white shadow-pop outline-none transition-[opacity,scale] duration-100 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0";

export function Menu({
  trigger,
  children,
  align = "end",
  side,
}: {
  trigger: ReactElement;
  children: ReactNode;
  align?: "start" | "end";
  side?: "top" | "bottom";
}) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner sideOffset={6} align={align} side={side} className="z-50">
          <BaseMenu.Popup className={cn(popup, "max-h-(--available-height) min-w-48 overflow-y-auto p-1")}>{children}</BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

const itemClass =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-brand-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:text-muted";

export function MenuItem({
  href,
  danger,
  children,
  ...p
}: {
  href?: string;
  danger?: boolean;
  disabled?: boolean;
  target?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const cls = cn(itemClass, danger && "text-danger data-highlighted:bg-danger-soft [&_svg]:text-danger");
  if (href)
    return (
      <BaseMenu.LinkItem className={cls} closeOnClick render={<Link href={href} target={p.target} />}>
        {children}
      </BaseMenu.LinkItem>
    );
  return (
    <BaseMenu.Item className={cls} disabled={p.disabled} onClick={p.onClick}>
      {children}
    </BaseMenu.Item>
  );
}

export const MenuSeparator = () => <BaseMenu.Separator className="my-1 h-px bg-line" />;

export function Popover({ trigger, title, children }: { trigger: ReactElement; title: string; children: ReactNode }) {
  return (
    <BasePopover.Root>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="end" className="z-50">
          <BasePopover.Popup className={cn(popup, "w-88 max-w-[calc(100vw-2rem)]")}>
            <BasePopover.Title className="sr-only">{title}</BasePopover.Title>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
