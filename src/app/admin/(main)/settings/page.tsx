import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { PlatformView } from "@/features/admin/platform-view";

export const metadata: Metadata = { title: "Platform settings" };

export default function Page() {
  return <DataGate scope="admin"><PlatformView /></DataGate>;
}
