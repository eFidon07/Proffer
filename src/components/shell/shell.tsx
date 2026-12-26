"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  Activity as Pulse, Bell, Blocks, Building2, CreditCard, Flag, FileText, Home, LayoutTemplate, LifeBuoy, LogOut, Megaphone, Menu as MenuIcon,
  Package, Palette, Plus, RotateCcw, ScrollText, Settings, ShieldCheck, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Avatar, Logo } from "@/components/ui/misc";
import { Menu, MenuItem, MenuSeparator, Popover } from "@/components/ui/overlay";
import { isDemo } from "@/lib/api";
import { auth } from "@/lib/api/auth";
import { timeAgo } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app-store";

type Side = "app" | "admin";
type NavItem = { href: string; label: string; icon: LucideIcon; count?: (d: ReturnType<typeof useApp.getState>["data"]) => number };

const nav: Record<Side, { main: NavItem[]; foot: NavItem[] }> = {
  app: {
    main: [
      { href: "/dashboard", label: "Home", icon: Home },
      { href: "/quotes", label: "Quotations", icon: FileText },
      { href: "/clients", label: "Clients", icon: Users },
      { href: "/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/catalogue", label: "Catalogue", icon: Package },
      { href: "/brand", label: "Brand kit", icon: Palette },
    ],
    foot: [
      { href: "/help", label: "Help", icon: LifeBuoy },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
  admin: {
    main: [
      { href: "/admin", label: "Overview", icon: Pulse },
      { href: "/admin/users", label: "Users", icon: Building2 },
      { href: "/admin/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/admin/reports", label: "Reports", icon: Flag, count: (d) => d.reports?.filter((r) => r.status === "open").length ?? 0 },
      { href: "/admin/support", label: "Support", icon: LifeBuoy, count: (d) => d.tickets?.filter((t) => t.status === "open").length ?? 0 },
      { href: "/admin/billing", label: "Plans and billing", icon: CreditCard },
      { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText },
    ],
    foot: [{ href: "/admin/settings", label: "Platform settings", icon: Blocks }],
  },
};

function NavLinks({ side, onNavigate }: { side: Side; onNavigate?: () => void }) {
  const path = usePathname();
  const data = useApp((s) => s.data);
  const dark = side === "admin";
  const link = (n: NavItem) => {
    const active = n.href === "/admin" ? path === n.href : path === n.href || path.startsWith(`${n.href}/`);
    const count = n.count?.(data) ?? 0;
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors [&_svg]:size-4.5",
            dark
              ? "text-brand-200 hover:bg-white/8 hover:text-white focus-visible:outline-canary-300"
              : "text-muted hover:bg-brand-50 hover:text-ink",
            active && (dark ? "bg-white/12 text-white" : "bg-brand-100 text-brand-800 hover:bg-brand-100"),
          )}
        >
          <n.icon aria-hidden /> {n.label}
          {count > 0 && (
            <span className="tabular ml-auto rounded-sm bg-canary-300 px-1.5 text-[13px] text-ink">
              {count}<span className="sr-only"> open</span>
            </span>
          )}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto">
      <ul className="space-y-0.5">{nav[side].main.map(link)}</ul>
      <ul className="space-y-0.5">{nav[side].foot.map(link)}</ul>
    </nav>
  );
}

function SidebarBody({ side, onNavigate }: { side: Side; onNavigate?: () => void }) {
  const readOnly = useApp((s) => s.data.me?.access === "Viewer");
  return (
    <>
      <div className="px-2">
        <Link href={side === "admin" ? "/admin" : "/dashboard"} onClick={onNavigate}><Logo light={side === "admin"} /></Link>
        {side === "admin" && <p className="mt-1 pl-10 text-[13px] text-brand-200">Admin console</p>}
      </div>
      {side === "app" && !readOnly && (
        <ButtonLink href="/quotes/new" onClick={onNavigate} className="mt-6 w-full"><Plus /> New quotation</ButtonLink>
      )}
      <div className="mt-5 flex min-h-0 flex-1 flex-col">
        <Suspense fallback={null}><NavLinks side={side} onNavigate={onNavigate} /></Suspense>
      </div>
    </>
  );
}

function MobileNav({ side }: { side: Side }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger aria-label="Open menu" className={buttonClass({ variant: "ghost", size: "icon" }, "lg:hidden")}><MenuIcon /></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-brand-900/45 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className={cn("fixed inset-y-0 left-0 z-50 flex w-72 flex-col p-4 transition-transform duration-200 outline-none data-ending-style:-translate-x-full data-starting-style:-translate-x-full", side === "admin" ? "bg-brand-900" : "bg-white")}>
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <Dialog.Close aria-label="Close menu" className={cn("absolute top-4 right-3 grid size-9 place-items-center rounded-md", side === "admin" && "text-white")}><X className="size-4" /></Dialog.Close>
          <SidebarBody side={side} onNavigate={() => setOpen(false)} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Notices() {
  const notices = useApp((s) => s.data.notices) ?? [];
  const put = useApp((s) => s.put);
  const unread = notices.filter((n) => !n.read);
  return (
    <Popover
      title="Notifications"
      trigger={
        <Button variant="ghost" size="icon" className="relative" aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}>
          <Bell />
          {unread.length > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full border-2 border-white bg-danger" />}
        </Button>
      }
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <p className="text-sm font-semibold">Notifications</p>
        <Button variant="ghost" size="sm" disabled={!unread.length} onClick={() => unread.forEach((n) => void put("notices", { ...n, read: true }))}>Mark all read</Button>
      </div>
      <ul className="max-h-96 overflow-y-auto">
        {notices.map((n) => (
          <li key={n.id} className="border-b border-line last:border-0">
            <Link href={n.href} onClick={() => !n.read && void put("notices", { ...n, read: true })} className="flex gap-3 px-4 py-3 text-sm hover:bg-panel">
              <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-600")} />
              <span><span className={cn("block", !n.read && "font-medium")}>{n.text}</span><span className="text-[13px] text-muted">{timeAgo(n.at)}</span></span>
            </Link>
          </li>
        ))}
        {!notices.length && <li className="px-4 py-8 text-center text-sm text-muted">You will see opens, questions and signatures here.</li>}
      </ul>
    </Popover>
  );
}

/** Ends the session, then does a full page load so no private data is left in memory. */
async function signOut(side: Side) {
  try {
    await auth.signOut();
  } catch (e) {
    // 401 means the session had already ended, which is what we want.
    if ((e as { status?: number }).status !== 401) {
      toast.error("You are still signed in", { description: "Signing out did not work. Check your connection, then try again." });
      return;
    }
  }
  window.location.replace(side === "app" ? "/login" : "/admin-login");
}

function UserMenu({ side }: { side: Side }) {
  const settings = useApp((s) => s.data.settings);
  const me = useApp((s) => s.data.me);
  const name = (side === "app" && settings?.fullName) || me?.name || "Account";
  return (
    <Menu trigger={<button type="button" aria-label="Account menu" className="rounded-full"><Avatar name={name} /></button>}>
      <div className="px-2.5 pt-2 pb-1.5 text-sm"><p className="font-medium">{name}</p>{side === "app" && <p className="text-[13px] text-muted">{settings?.email}</p>}</div>
      <MenuSeparator />
      {side === "app" && <MenuItem href="/settings"><Settings /> Settings</MenuItem>}
      {me?.admin && <MenuItem href={side === "app" ? "/admin" : "/dashboard"}><ShieldCheck /> {side === "app" ? "Admin console" : "Switch to user app"}</MenuItem>}
      {isDemo && <MenuItem onClick={() => void import("@/lib/api/mock").then((m) => { m.resetDemo(); window.location.reload(); })}><RotateCcw /> Reset demo data</MenuItem>}
      <MenuSeparator />
      <MenuItem onClick={() => void signOut(side)}><LogOut /> Sign out</MenuItem>
    </Menu>
  );
}

function Banner() {
  const [closed, setClosed] = useState<string[]>([]);
  const plan = useApp((s) => s.data.settings?.plan);
  const list = useApp((s) => s.data.announcements) ?? [];
  const a = list.find((x) => x.live && !closed.includes(x.id) && (x.audience === "everyone" || x.audience === plan));
  if (!a) return null;
  return (
    <div role="status" className={cn("flex items-start gap-3 px-4 py-2.5 text-sm sm:px-8", a.tone === "warning" ? "bg-rose-100" : "bg-canary-100")}>
      <p className="flex-1"><strong className="font-semibold">{a.title}.</strong> {a.body}</p>
      <button type="button" aria-label="Dismiss announcement" onClick={() => setClosed((c) => [...c, a.id])}><X className="size-4" /></button>
    </div>
  );
}

export function Shell({ side, children }: { side: Side; children: ReactNode }) {
  // Browsers can bring back a frozen copy of this page with the Back button. Reload it so the session is checked again.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && window.location.reload();
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_1fr]">
      <aside className={cn("no-print sticky top-0 hidden h-dvh flex-col p-4 pt-5 lg:flex", side === "admin" ? "bg-brand-900" : "border-r border-line bg-white")}>
        <SidebarBody side={side} />
      </aside>
      <div className="min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-15 items-center gap-2 border-b border-line bg-white px-4 sm:px-8">
          <MobileNav side={side} />
          <Link href={side === "admin" ? "/admin" : "/dashboard"} className="lg:hidden" aria-label="Home"><Logo /></Link>
          <div className="ml-auto flex items-center gap-2">
            {side === "app" && <Notices />}
            <UserMenu side={side} />
          </div>
        </header>
        {side === "app" && <Banner />}
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
