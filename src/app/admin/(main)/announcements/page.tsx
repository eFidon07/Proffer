import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { AnnouncementsView } from "@/features/admin/announcements-view";

export const metadata: Metadata = { title: "Announcements" };

export default function Page() {
  return <DataGate scope="admin"><AnnouncementsView /></DataGate>;
}
