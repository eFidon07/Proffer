import type { Metadata } from "next";
import { DataGate } from "@/components/shell/data-gate";
import { UsersView } from "@/features/admin/users-view";

export const metadata: Metadata = { title: "Users" };

export default function Page() {
  return <DataGate scope="admin"><UsersView /></DataGate>;
}
