import { Shell } from "@/components/shell/shell";

/** Sidebar layout for admins. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell side="admin">{children}</Shell>;
}
