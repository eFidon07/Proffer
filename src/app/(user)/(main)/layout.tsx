import { Shell } from "@/components/shell/shell";

/** Sidebar layout for signed-in users. The editor sits outside it to use the full screen. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell side="app">{children}</Shell>;
}
